import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { buildPackage } from "@/lib/packages";

export const maxDuration = 300;

// Multipart upload: files (in order), vendor, remarks. Returns the new package id.
export async function POST(req: Request, { params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  const { user } = await requireProject(id);
  const s = await prisma.requiredSubmittal.findUnique({ where: { id: sid, projectId: id } });
  if (!s) return Response.json({ error: "Submittal not found" }, { status: 404 });

  const fd = await req.formData();
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return Response.json({ error: "Add at least one vendor document." }, { status: 400 });
  try {
    const pkg = await buildPackage({
      submittalId: sid,
      user,
      files: await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))),
      vendor: String(fd.get("vendor") ?? "").trim(),
      remarks: String(fd.get("remarks") ?? "").trim(),
    });
    return Response.json({ packageId: pkg.id, revision: pkg.revision });
  } catch (err) {
    console.error(err);
    return Response.json({ error: err instanceof Error ? err.message : "Could not build the package." }, { status: 500 });
  }
}
