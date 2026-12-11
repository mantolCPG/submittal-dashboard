"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireCompanyAdmin } from "@/lib/session";
import { readTable } from "@/lib/sheets";
import { parseRole, projectRoleFor } from "@/lib/roles";
import { projectHeader, yesNo } from "@/lib/projects";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function saveCsi(fd: FormData) {
  await requireCompanyAdmin();
  const code = str(fd, "code");
  if (!code) return;
  const data = { division: str(fd, "division"), title: str(fd, "title"), scope: str(fd, "scope"), active: fd.get("active") !== "off" };
  const max = await prisma.csiSection.aggregate({ _max: { sortOrder: true } });
  await prisma.csiSection.upsert({ where: { code }, update: data, create: { code, ...data, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
  revalidatePath("/admin/csi");
}

export async function toggleCsi(id: string, active: boolean) {
  await requireCompanyAdmin();
  await prisma.csiSection.update({ where: { id }, data: { active } });
  revalidatePath("/admin/csi");
}

export async function uploadCsi(_prev: unknown, fd: FormData) {
  await requireCompanyAdmin();
  const file = fd.get("file") as File | null;
  if (!file || file.size === 0) return { error: "Choose an .xlsx or .csv file." };
  const { rows, matched } = await readTable(
    await file.arrayBuffer(),
    file.name,
    {
      division: ["CSI Division / Category", "Division", "CSI Division"],
      code: ["Spec Section", "CSI Code", "Spec Section #", "Section"],
      title: ["Section Title", "Title", "Spec Section Name", "Name"],
      scope: ["Scope Description", "Scope", "Description"],
    },
    { sheetNames: ["Master Spec Database"] },
  );
  if (!matched.includes("code") || !matched.includes("title")) return { error: "Need at least \"Spec Section\" and \"Section Title\" columns." };
  const replace = str(fd, "mode") === "replace";
  let order = replace ? 0 : (await prisma.csiSection.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
  const codes: string[] = [];
  await prisma.$transaction(
    rows.filter((r) => r.code && r.title).map((r) => {
      codes.push(r.code);
      const data = { division: r.division ?? "", title: r.title, scope: r.scope ?? "", active: true, sortOrder: ++order };
      return prisma.csiSection.upsert({ where: { code: r.code }, update: data, create: { code: r.code, ...data } });
    }),
  );
  // Replacing hides sections not in the new file rather than deleting them, so old projects keep their names.
  if (replace) await prisma.csiSection.updateMany({ where: { code: { notIn: codes } }, data: { active: false } });
  revalidatePath("/admin/csi");
  return { ok: `Loaded ${codes.length} spec sections.` };
}

export async function saveType(fd: FormData) {
  await requireCompanyAdmin();
  const id = str(fd, "id");
  const data = { name: str(fd, "name"), formaName: str(fd, "formaName") || str(fd, "name"), defaultOn: fd.get("defaultOn") === "on" };
  if (!data.name) return;
  if (id) await prisma.submittalType.update({ where: { id }, data });
  else {
    const max = await prisma.submittalType.aggregate({ _max: { sortOrder: true } });
    await prisma.submittalType.create({ data: { ...data, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
  }
  revalidatePath("/admin/types");
}

export async function deleteType(id: string) {
  await requireCompanyAdmin();
  await prisma.submittalType.delete({ where: { id } });
  revalidatePath("/admin/types");
}

const ROLE_KEYS = ["COMPANY_ADMIN", "PROJECT_ADMIN", "MEMBER"];

export async function setUserRole(userId: string, fd: FormData) {
  const me = await requireCompanyAdmin();
  const role = str(fd, "role");
  if (me.id === userId || !ROLE_KEYS.includes(role)) return; // cannot change your own role
  await prisma.user.update({ where: { id: userId }, data: { role, isCompanyAdmin: role === "COMPANY_ADMIN" } });
  revalidatePath("/admin/users");
}

const fullName = (first: string, last: string) => [first, last].filter(Boolean).join(" ") || null;

export async function addUser(fd: FormData) {
  await requireCompanyAdmin();
  const email = str(fd, "email").toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return;
  const role = ROLE_KEYS.includes(str(fd, "role")) ? str(fd, "role") : "MEMBER";
  const firstName = str(fd, "firstName"), lastName = str(fd, "lastName");
  const data = { firstName, lastName, name: fullName(firstName, lastName) ?? undefined, role, isCompanyAdmin: role === "COMPANY_ADMIN" };
  await prisma.user.upsert({ where: { email }, update: data, create: { email, ...data } });
  revalidatePath("/admin/users");
}

/** Bulk add or update users from the template: First Name, Last Name, Email, Role, Projects (optional). */
export async function uploadUsers(_prev: unknown, fd: FormData) {
  const me = await requireCompanyAdmin();
  const file = fd.get("file") as File | null;
  if (!file || file.size === 0) return { error: "Choose the filled-in template (.xlsx or .csv)." };
  const projects = await prisma.project.findMany({ select: { id: true, number: true, name: true } });
  const { rows, matched } = await readTable(await file.arrayBuffer(), file.name, {
    ...Object.fromEntries(projects.map((p) => [`p_${p.id}`, [projectHeader(p)]])),
    firstName: ["First Name", "First"],
    lastName: ["Last Name", "Last", "Surname"],
    email: ["Email", "Email Address", "E-mail"],
    role: ["Role", "User Role", "Access"],
    projects: ["Projects", "Project Numbers", "Project No.", "Project #"],
  }, { sheetNames: ["Users"] });
  if (!matched.includes("email")) return { error: "The file needs an \"Email\" column. Download the template to see the layout." };

  const findProject = (v: string) => {
    const n = v.trim().toLowerCase();
    return projects.find((p) => p.number.toLowerCase() === n) ?? projects.find((p) => p.name.toLowerCase() === n);
  };
  const problems: string[] = [];
  let added = 0, updated = 0, joined = 0, left = 0;
  for (const [i, r] of rows.entries()) {
    const line = i + 2;
    const email = (r.email ?? "").trim().toLowerCase();
    if (!email && !r.firstName && !r.lastName) continue;
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) { problems.push(`Row ${line}: "${r.email ?? ""}" is not an email.`); continue; }
    const role = r.role ? parseRole(r.role) : "MEMBER";
    if (!role) { problems.push(`Row ${line}: role "${r.role}" not recognised (use Company Admin, Project Admin or Project Member).`); continue; }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing?.id === me.id && role !== "COMPANY_ADMIN") { problems.push(`Row ${line}: skipped your own role change.`); }
    const firstName = (r.firstName ?? "").trim(), lastName = (r.lastName ?? "").trim();
    const effRole = existing?.id === me.id ? "COMPANY_ADMIN" : role;
    const data = {
      ...(firstName || lastName ? { firstName, lastName, name: fullName(firstName, lastName) } : {}),
      role: effRole,
      isCompanyAdmin: effRole === "COMPANY_ADMIN",
    };
    const user = await prisma.user.upsert({ where: { email }, update: data, create: { email, ...data } });
    if (existing) updated++; else added++;
    // Yes/No grid: one column per project.
    for (const p of projects) {
      const v = yesNo(r[`p_${p.id}`]);
      if (v === true) {
        const prole = projectRoleFor(effRole);
        await prisma.projectMember.upsert({ where: { projectId_userId: { projectId: p.id, userId: user.id } }, update: { role: prole }, create: { projectId: p.id, userId: user.id, role: prole } });
        joined++;
      } else if (v === false && user.id !== me.id) {
        left += (await prisma.projectMember.deleteMany({ where: { projectId: p.id, userId: user.id } })).count;
      }
    }
    for (const ref of (r.projects ?? "").split(/[,;]+/).map((x) => x.trim()).filter(Boolean)) {
      const p = findProject(ref);
      if (!p) { problems.push(`Row ${line}: no project "${ref}".`); continue; }
      const prole = projectRoleFor(effRole);
      await prisma.projectMember.upsert({ where: { projectId_userId: { projectId: p.id, userId: user.id } }, update: { role: prole }, create: { projectId: p.id, userId: user.id, role: prole } });
      joined++;
    }
  }
  revalidatePath("/admin/users");
  const ok = `Added ${added} and updated ${updated} user${added + updated === 1 ? "" : "s"}${joined ? `, with ${joined} project assignment${joined === 1 ? "" : "s"}` : ""}${left ? `; removed ${left} project assignment${left === 1 ? "" : "s"}` : ""}.`;
  return problems.length ? { ok, error: problems.slice(0, 12).join(" ") + (problems.length > 12 ? ` (+${problems.length - 12} more)` : "") } : { ok };
}
