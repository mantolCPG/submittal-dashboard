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

/**
 * Imports the CP Cost Code Master workbook (or any sheet with the same headings):
 * cost codes with their CSI division and assigned purchaser, plus the purchasing team list.
 * Existing cost codes are updated in place; codes missing from the file are left as they are.
 */
export async function uploadCostCodeMaster(_prev: unknown, fd: FormData) {
  await requireCompanyAdmin();
  const file = fd.get("file") as File | null;
  if (!file || file.size === 0) return { error: "Choose an .xlsx or .csv file." };
  const data = await file.arrayBuffer();
  const { rows, matched } = await readTable(
    data,
    file.name,
    {
      code: ["CP Cost Code", "Cost Code", "Code"],
      description: ["Description", "Cost Code Description"],
      active: ["Active"],
      division: ["CSI Division", "Division", "CSI"],
      purchaser: ["Assigned Purchaser", "Purchaser", "Purchasing Agent", "Purchasing Manager"],
      notes: ["Notes"],
      bundle: ["Scope Bundle", "Bundle"],
    },
    { sheetNames: ["1 - Master Cost Code List", "Master Cost Code List"], minMatches: 3 },
  );
  if (!matched.includes("code") || !matched.includes("division")) return { error: "Need at least \"CP Cost Code\" and \"CSI Division\" columns." };

  const codes = rows.filter((r) => r.code);
  const { guessEmail } = await import("@/lib/purchasers");
  await prisma.$transaction(
    codes.map((r) => {
      const div = (r.division ?? "").trim();
      const m = div.match(/^(\d{2})\s*-?\s*(.*)$/);
      const rec = {
        description: r.description ?? "",
        active: !/^no$/i.test((r.active ?? "").trim()),
        division: m ? m[1] : div.slice(0, 2),
        divisionTitle: m ? m[2] : div,
        purchaserName: (r.purchaser ?? "").trim(),
        bundle: r.bundle ?? "",
        notes: r.notes ?? "",
      };
      return prisma.costCode.upsert({ where: { code: r.code.trim() }, update: rec, create: { code: r.code.trim(), ...rec } });
    }),
  );

  // Purchasing team: the Personnel Assignments tab if present, plus every purchaser named on a cost code.
  const team = await readTable(
    data,
    file.name,
    { name: ["Team Member", "Name", "Purchaser"], title: ["Title / Role", "Title", "Role"], email: ["Email", "E-mail"] },
    { sheetNames: ["3 - Personnel Assignments", "Personnel Assignments"], minMatches: 2 },
  ).catch(() => ({ rows: [] as Record<string, string>[], matched: [] as string[] }));
  const people = new Map<string, { title: string; email: string }>();
  for (const t of team.matched.includes("email") ? team.rows : []) {
    const n = (t.name ?? "").trim();
    if (n && !/^(total|unassigned cost codes)/i.test(n)) people.set(n, { title: t.title ?? "", email: (t.email ?? "").trim().toLowerCase() });
  }
  for (const r of codes) {
    const n = (r.purchaser ?? "").trim();
    if (n && !people.has(n)) people.set(n, { title: "", email: "" });
  }
  let guessed = 0;
  for (const [name, p] of people) {
    if (/unassigned/i.test(name)) continue;
    const existing = await prisma.purchaser.findUnique({ where: { name } });
    const email = p.email || existing?.email || guessEmail(name);
    if (!p.email && !existing?.email && email) guessed++;
    await prisma.purchaser.upsert({
      where: { name },
      update: { title: p.title || existing?.title || "", email },
      create: { name, title: p.title, email },
    });
  }
  revalidatePath("/admin", "layout");
  const active = codes.filter((r) => !/^no$/i.test((r.active ?? "").trim())).length;
  return { ok: `Loaded ${codes.length} cost codes (${active} active) and ${people.size} purchasers${guessed ? `; filled ${guessed} emails from the name pattern` : ""}.` };
}

export async function savePurchaser(fd: FormData) {
  await requireCompanyAdmin();
  const id = str(fd, "id");
  const data = { name: str(fd, "name"), title: str(fd, "title"), email: str(fd, "email").toLowerCase() };
  if (!data.name) return;
  if (id) {
    const old = await prisma.purchaser.findUnique({ where: { id } });
    await prisma.purchaser.update({ where: { id }, data });
    // Keep cost codes pointing at a renamed purchaser.
    if (old && old.name !== data.name) await prisma.costCode.updateMany({ where: { purchaserName: old.name }, data: { purchaserName: data.name } });
  } else {
    const { guessEmail } = await import("@/lib/purchasers");
    await prisma.purchaser.upsert({ where: { name: data.name }, update: data, create: { ...data, email: data.email || guessEmail(data.name) } });
  }
  revalidatePath("/admin", "layout");
}

export async function setCostCodePurchaser(id: string, fd: FormData) {
  await requireCompanyAdmin();
  await prisma.costCode.update({ where: { id }, data: { purchaserName: str(fd, "purchaserName") } });
  revalidatePath("/admin", "layout");
}
