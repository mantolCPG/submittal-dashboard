"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireCompanyAdmin, requireProject } from "@/lib/session";
import { putFile, deleteFile } from "@/lib/storage";
import { templateFieldNames, guessFieldMap, COVER_FIELDS } from "@/lib/pdf";

export async function uploadCover(_prev: unknown, fd: FormData) {
  await requireCompanyAdmin();
  const file = fd.get("file") as File | null;
  const name = String(fd.get("name") ?? "").trim() || file?.name || "Cover page";
  if (!file || file.size === 0) return { error: "Choose a PDF." };
  if (!file.name.toLowerCase().endsWith(".pdf")) return { error: "Upload the cover page as a fillable PDF. In Word, save as PDF, then add form fields in Acrobat (Prepare Form)." };
  const data = new Uint8Array(await file.arrayBuffer());
  let fields: string[];
  try {
    fields = await templateFieldNames(data);
  } catch {
    return { error: "Could not read that PDF." };
  }
  const fileKey = await putFile("covers", file.name, data);
  await prisma.coverTemplate.create({ data: { name, fileKey, fieldMap: guessFieldMap(fields) } });
  revalidatePath("/admin/covers");
  return fields.length
    ? { ok: `Uploaded. Found ${fields.length} form fields; check the field mapping below.` }
    : { ok: "Uploaded, but the PDF has no form fields, so nothing can be filled in. Add fields in Acrobat (Prepare Form) and upload again." };
}

export async function saveCoverMap(id: string, fd: FormData) {
  await requireCompanyAdmin();
  const valid = new Set(COVER_FIELDS.map((f) => f.key as string));
  const map: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("f:") && typeof v === "string" && valid.has(v)) map[k.slice(2)] = v;
  }
  await prisma.coverTemplate.update({ where: { id }, data: { fieldMap: map } });
  revalidatePath("/admin/covers");
}

export async function deleteCover(id: string) {
  await requireCompanyAdmin();
  const c = await prisma.coverTemplate.findUnique({ where: { id } });
  if (!c) return;
  await prisma.project.updateMany({ where: { coverTemplateId: id }, data: { coverTemplateId: null } });
  await prisma.coverTemplate.delete({ where: { id } });
  await deleteFile(c.fileKey);
  revalidatePath("/admin/covers");
}

export async function setProjectCover(projectId: string, fd: FormData) {
  await requireProject(projectId, "ADMIN");
  const id = String(fd.get("coverTemplateId") ?? "");
  await prisma.project.update({ where: { id: projectId }, data: { coverTemplateId: id || null } });
  revalidatePath(`/projects/${projectId}/settings`);
}
