"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireCompanyAdmin } from "@/lib/session";
import { readTable } from "@/lib/sheets";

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

export async function setCompanyAdmin(userId: string, value: boolean) {
  const me = await requireCompanyAdmin();
  if (me.id === userId) return; // cannot demote yourself
  await prisma.user.update({ where: { id: userId }, data: { isCompanyAdmin: value } });
  revalidatePath("/admin/users");
}

export async function addUser(fd: FormData) {
  await requireCompanyAdmin();
  const email = str(fd, "email").toLowerCase();
  if (!email.includes("@")) return;
  await prisma.user.upsert({
    where: { email },
    update: { isCompanyAdmin: fd.get("admin") === "on" ? true : undefined },
    create: { email, isCompanyAdmin: fd.get("admin") === "on" },
  });
  revalidatePath("/admin/users");
}
