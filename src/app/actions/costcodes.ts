"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireCompanyAdmin, requireProject } from "@/lib/session";
import { readTable } from "@/lib/sheets";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function uploadAgents(projectId: string, _prev: unknown, fd: FormData) {
  await requireProject(projectId, "ADMIN");
  const file = fd.get("file") as File | null;
  if (!file || file.size === 0) return { error: "Choose an .xlsx or .csv file." };
  const { rows, matched } = await readTable(await file.arrayBuffer(), file.name, {
    costCode: ["Cost Code", "Code", "Cost Code #"],
    description: ["Description", "Cost Code Description", "Scope"],
    agentName: ["Purchasing Agent", "Agent", "Buyer", "Name", "Responsible"],
    agentEmail: ["Email", "Agent Email", "Purchasing Agent Email", "E-mail"],
  });
  if (!matched.includes("costCode")) return { error: "No \"Cost Code\" column found. Download the sample for the headings." };
  const data = rows.filter((r) => r.costCode);
  await prisma.$transaction([
    ...(str(fd, "mode") === "replace" ? [prisma.costCodeAssignment.deleteMany({ where: { projectId } })] : []),
    ...data.map((r) =>
      prisma.costCodeAssignment.upsert({
        where: { projectId_costCode: { projectId, costCode: r.costCode } },
        update: { description: r.description ?? "", agentName: r.agentName ?? "", agentEmail: (r.agentEmail ?? "").toLowerCase() },
        create: { projectId, costCode: r.costCode, description: r.description ?? "", agentName: r.agentName ?? "", agentEmail: (r.agentEmail ?? "").toLowerCase() },
      }),
    ),
  ]);
  revalidatePath(`/projects/${projectId}`, "layout");
  return { ok: `Loaded ${data.length} cost codes.` };
}

export async function saveAgent(projectId: string, fd: FormData) {
  await requireProject(projectId, "ADMIN");
  const costCode = str(fd, "costCode");
  if (!costCode) return;
  const data = { description: str(fd, "description"), agentName: str(fd, "agentName"), agentEmail: str(fd, "agentEmail").toLowerCase() };
  await prisma.costCodeAssignment.upsert({
    where: { projectId_costCode: { projectId, costCode } },
    update: data,
    create: { projectId, costCode, ...data },
  });
  revalidatePath(`/projects/${projectId}`, "layout");
}

export async function deleteAgent(projectId: string, id: string) {
  await requireProject(projectId, "ADMIN");
  await prisma.costCodeAssignment.delete({ where: { id, projectId } });
  revalidatePath(`/projects/${projectId}`, "layout");
}

export async function uploadCostCodeMap(_prev: unknown, fd: FormData) {
  await requireCompanyAdmin();
  const file = fd.get("file") as File | null;
  if (!file || file.size === 0) return { error: "Choose an .xlsx or .csv file." };
  const { rows, matched } = await readTable(await file.arrayBuffer(), file.name, {
    costCode: ["Cost Code", "Code"],
    csiCode: ["CSI Code", "CSI", "Spec Section", "Spec Section #", "CSI Section", "Division"],
  });
  if (!matched.includes("costCode") || !matched.includes("csiCode")) return { error: "Need \"Cost Code\" and \"CSI Code\" columns." };
  // A cell may list several CSI codes separated by commas or semicolons.
  const pairs = rows.flatMap((r) =>
    (r.csiCode ?? "").split(/[;,\n]+/).map((c) => c.trim()).filter(Boolean).map((csiCode) => ({ costCode: r.costCode.trim(), csiCode })),
  ).filter((p) => p.costCode);
  await prisma.$transaction([
    ...(str(fd, "mode") === "replace" ? [prisma.costCodeCsi.deleteMany()] : []),
    prisma.costCodeCsi.createMany({ data: pairs, skipDuplicates: true }),
  ]);
  revalidatePath("/admin/cost-codes");
  return { ok: `Loaded ${pairs.length} cost code to CSI links.` };
}

export async function addCostCodeLink(fd: FormData) {
  await requireCompanyAdmin();
  const costCode = str(fd, "costCode"), csiCode = str(fd, "csiCode");
  if (!costCode || !csiCode) return;
  await prisma.costCodeCsi.upsert({ where: { costCode_csiCode: { costCode, csiCode } }, update: {}, create: { costCode, csiCode } });
  revalidatePath("/admin/cost-codes");
}

export async function deleteCostCodeLink(id: string) {
  await requireCompanyAdmin();
  await prisma.costCodeCsi.delete({ where: { id } });
  revalidatePath("/admin/cost-codes");
}
