"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireCompanyAdmin, requireProject, requireProjectCreator } from "@/lib/session";
import { parseDate } from "@/lib/sheets";
import { projectRoleFor } from "@/lib/roles";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function createProject(fd: FormData) {
  const user = await requireProjectCreator();
  const name = str(fd, "name");
  if (!name) return;
  const project = await prisma.project.create({
    data: {
      name,
      number: str(fd, "number"),
      market: str(fd, "market"),
      preparedBy: user.name ?? user.email,
      members: { create: { userId: user.id, role: "ADMIN" } },
    },
  });
  redirect(`/projects/${project.id}`);
}

export async function updateProject(projectId: string, fd: FormData) {
  await requireProject(projectId, "ADMIN");
  await prisma.project.update({
    where: { id: projectId },
    data: {
      name: str(fd, "name"),
      number: str(fd, "number"),
      market: str(fd, "market"),
      preparedBy: str(fd, "preparedBy"),
      targetStart: parseDate(str(fd, "targetStart")),
      reviewCycleDays: Number(str(fd, "reviewCycleDays")) || 14,
      defaultPriority: str(fd, "defaultPriority") || "Normal",
    },
  });
  revalidatePath(`/projects/${projectId}`, "layout");
}

export async function deleteProject(projectId: string) {
  await requireCompanyAdmin();
  await prisma.project.delete({ where: { id: projectId } });
  redirect("/submittals");
}

export async function inviteMember(projectId: string, fd: FormData) {
  await requireProject(projectId, "ADMIN");
  const emails = str(fd, "emails")
    .split(/[\s,;]+/)
    .map((e) => e.toLowerCase())
    .filter((e) => e.includes("@"));
  const chosen = str(fd, "role");
  for (const email of emails) {
    // The user row is created now; they get access the first time they sign in with this M365 email.
    const user = await prisma.user.upsert({ where: { email }, update: {}, create: { email } });
    // "Default" follows the person's company role: admins run the project, members build packages.
    const role = chosen === "ADMIN" || chosen === "MEMBER" ? chosen : projectRoleFor(user.role);
    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: user.id } },
      update: { role },
      create: { projectId, userId: user.id, role },
    });
  }
  revalidatePath(`/projects/${projectId}/members`);
}

export async function setMemberRole(projectId: string, memberId: string, role: string) {
  await requireProject(projectId, "ADMIN");
  await prisma.projectMember.update({ where: { id: memberId, projectId }, data: { role: role === "ADMIN" ? "ADMIN" : "MEMBER" } });
  revalidatePath(`/projects/${projectId}/members`);
}

export async function removeMember(projectId: string, memberId: string) {
  await requireProject(projectId, "ADMIN");
  await prisma.projectMember.delete({ where: { id: memberId, projectId } });
  revalidatePath(`/projects/${projectId}/members`);
}
