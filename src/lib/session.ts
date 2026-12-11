import { redirect, notFound } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";

export async function currentUser() {
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (!email) return null;
  return prisma.user.findUnique({ where: { email } });
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/signin");
  return user;
}

export async function requireCompanyAdmin() {
  const user = await requireUser();
  if (!user.isCompanyAdmin) redirect("/");
  return user;
}

/** Company admins and project admins can create projects. */
export async function requireProjectCreator() {
  const user = await requireUser();
  if (!user.isCompanyAdmin && user.role !== "PROJECT_ADMIN") redirect("/");
  return user;
}

/** Returns the project and the user's effective role. Company admins act as project admins everywhere. */
export async function requireProject(projectId: string, need: "MEMBER" | "ADMIN" = "MEMBER") {
  const user = await requireUser();
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) notFound();
  let role: "ADMIN" | "MEMBER" | null = user.isCompanyAdmin ? "ADMIN" : null;
  if (!role) {
    const m = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: user.id } },
    });
    role = (m?.role as "ADMIN" | "MEMBER" | undefined) ?? null;
  }
  if (!role) notFound();
  // Project Members can only build packages, even if a project lists them as an admin.
  if (!user.isCompanyAdmin && user.role === "MEMBER") role = "MEMBER";
  if (need === "ADMIN" && role !== "ADMIN") redirect(`/projects/${projectId}`);
  return { user, project, role, isAdmin: role === "ADMIN" };
}
