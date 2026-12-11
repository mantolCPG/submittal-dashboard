"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { readTable, parseDate } from "@/lib/sheets";
import { SUBMITTAL_UPLOAD_FIELDS } from "@/lib/forma";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Same rule as the V3 generator: each ticked type on a spec section becomes its own row. */
export async function generateFromSelection(projectId: string, picks: { code: string; types: string[] }[], mode: "append" | "replace") {
  const { project } = await requireProject(projectId, "ADMIN");
  const sections = await prisma.csiSection.findMany({ where: { code: { in: picks.map((p) => p.code) } } });
  const byCode = new Map(sections.map((s) => [s.code, s]));
  const types = await prisma.submittalType.findMany();
  const formaName = new Map(types.map((t) => [t.name, t.formaName]));

  const existing = mode === "append"
    ? await prisma.requiredSubmittal.findMany({ where: { projectId }, select: { specSection: true, type: true, sortOrder: true } })
    : [];
  const have = new Set(existing.map((e) => `${e.specSection}|${e.type}`));
  let order = existing.reduce((m, e) => Math.max(m, e.sortOrder), 0);

  const rows = [];
  for (const p of picks.sort((a, b) => (byCode.get(a.code)?.sortOrder ?? 0) - (byCode.get(b.code)?.sortOrder ?? 0))) {
    const s = byCode.get(p.code);
    if (!s) continue;
    for (const t of p.types) {
      const type = formaName.get(t) ?? t;
      if (have.has(`${s.code}|${type}`)) continue;
      rows.push({
        projectId,
        sortOrder: ++order,
        specSection: s.code,
        specSectionName: s.title,
        title: `${s.title} - ${type}`,
        description: s.scope,
        type,
        priority: project.defaultPriority,
      });
    }
  }
  await prisma.$transaction([
    ...(mode === "replace" ? [prisma.requiredSubmittal.deleteMany({ where: { projectId } })] : []),
    prisma.requiredSubmittal.createMany({ data: rows }),
  ]);
  revalidatePath(`/projects/${projectId}`);
  return { added: rows.length };
}

export async function uploadSubmittalList(projectId: string, _prev: unknown, fd: FormData) {
  const { project } = await requireProject(projectId, "ADMIN");
  const file = fd.get("file") as File | null;
  if (!file || file.size === 0) return { error: "Choose an .xlsx or .csv file." };
  const { rows, matched } = await readTable(await file.arrayBuffer(), file.name, SUBMITTAL_UPLOAD_FIELDS, {
    sheetNames: ["Autodesk Template", "Submittal Log", "Required Submittals"],
    minMatches: 3,
  });
  if (!matched.includes("specSection")) return { error: "No \"Spec Section #\" column found. Use the Forma template headings (download the sample)." };
  const sections = await prisma.csiSection.findMany();
  const byCode = new Map(sections.map((s) => [s.code.replace(/\s+/g, ""), s]));
  const mode = str(fd, "mode") === "replace" ? "replace" : "append";
  const last = await prisma.requiredSubmittal.aggregate({ where: { projectId }, _max: { sortOrder: true } });
  let order = mode === "replace" ? 0 : last._max.sortOrder ?? 0;

  const data = rows
    .filter((r) => r.specSection)
    .map((r) => {
      const csi = byCode.get(r.specSection.replace(/\s+/g, ""));
      const name = r.specSectionName || csi?.title || "";
      return {
        projectId,
        sortOrder: ++order,
        specSection: r.specSection,
        specSectionName: name,
        subSpecSection: r.subSpecSection ?? "",
        title: r.title || [name, r.type].filter(Boolean).join(" - ") || r.specSection,
        description: r.description || csi?.scope || "",
        type: r.type ?? "",
        priority: r.priority || project.defaultPriority,
        responsibleContractor: r.responsibleContractor ?? "",
        submitterDueDate: parseDate(r.submitterDueDate),
        manager: r.manager ?? "",
        managerDueDate: parseDate(r.managerDueDate),
        watchers: r.watchers ?? "",
        requiredDate: parseDate(r.requiredDate),
        requiredApprovalDate: parseDate(r.requiredApprovalDate),
        requiredOnJobSiteDate: parseDate(r.requiredOnJobSiteDate),
        leadTimeDays: r.leadTimeDays ? Number(r.leadTimeDays) || null : null,
      };
    });
  await prisma.$transaction([
    ...(mode === "replace" ? [prisma.requiredSubmittal.deleteMany({ where: { projectId } })] : []),
    prisma.requiredSubmittal.createMany({ data }),
  ]);
  revalidatePath(`/projects/${projectId}`);
  return { ok: `Imported ${data.length} submittals.` };
}

export async function updateSubmittal(projectId: string, id: string, fd: FormData) {
  await requireProject(projectId, "ADMIN");
  const lead = str(fd, "leadTimeDays");
  await prisma.requiredSubmittal.update({
    where: { id, projectId },
    data: {
      specSection: str(fd, "specSection"),
      specSectionName: str(fd, "specSectionName"),
      subSpecSection: str(fd, "subSpecSection"),
      title: str(fd, "title"),
      description: str(fd, "description"),
      type: str(fd, "type"),
      priority: str(fd, "priority"),
      responsibleContractor: str(fd, "responsibleContractor"),
      submitterDueDate: parseDate(str(fd, "submitterDueDate")),
      manager: str(fd, "manager"),
      managerDueDate: parseDate(str(fd, "managerDueDate")),
      watchers: str(fd, "watchers"),
      requiredDate: parseDate(str(fd, "requiredDate")),
      requiredApprovalDate: parseDate(str(fd, "requiredApprovalDate")),
      requiredOnJobSiteDate: parseDate(str(fd, "requiredOnJobSiteDate")),
      leadTimeDays: lead ? Number(lead) || null : null,
      costCode: str(fd, "costCode"),
    },
  });
  revalidatePath(`/projects/${projectId}`);
  redirect(`/projects/${projectId}`);
}

export async function deleteSubmittal(projectId: string, id: string) {
  await requireProject(projectId, "ADMIN");
  await prisma.requiredSubmittal.delete({ where: { id, projectId } });
  revalidatePath(`/projects/${projectId}`);
}

export async function deleteAllSubmittals(projectId: string) {
  await requireProject(projectId, "ADMIN");
  await prisma.requiredSubmittal.deleteMany({ where: { projectId } });
  revalidatePath(`/projects/${projectId}`);
}

/**
 * Sets the cost code on one required submittal. With `remember`, also links the spec section to that cost code
 * company-wide, so the same spec section fills in by itself on this and future projects.
 */
export async function setSubmittalCostCode(projectId: string, id: string, costCode: string, remember: boolean) {
  await requireProject(projectId, "ADMIN");
  const s = await prisma.requiredSubmittal.update({ where: { id, projectId }, data: { costCode } });
  if (remember && costCode) {
    await prisma.costCodeCsi.upsert({
      where: { costCode_csiCode: { costCode, csiCode: s.specSection } },
      update: {},
      create: { costCode, csiCode: s.specSection },
    });
    // Rows elsewhere with the same spec section and no choice now follow the new link; nothing else to update.
  }
  revalidatePath(`/projects/${projectId}`);
}
