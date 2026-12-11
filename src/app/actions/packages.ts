"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { renderFinal } from "@/lib/packages";

/** Saves the edited summary and remarks, then rebuilds the cover and final PDF. */
export async function updatePackageCover(projectId: string, packageId: string, fd: FormData) {
  await requireProject(projectId);
  const pkg = await prisma.package.findUnique({ where: { id: packageId }, include: { submittal: true } });
  if (!pkg || pkg.submittal.projectId !== projectId) return;
  await prisma.package.update({
    where: { id: packageId },
    data: {
      changeSummary: String(fd.get("changeSummary") ?? "").trim(),
      remarks: String(fd.get("remarks") ?? "").trim(),
      vendor: String(fd.get("vendor") ?? "").trim(),
    },
  });
  await renderFinal(packageId);
  revalidatePath(`/projects/${projectId}/library/${packageId}`);
}
