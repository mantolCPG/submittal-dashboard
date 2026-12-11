import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { getFile } from "@/lib/storage";

// Downloads a package's final PDF, or one of its original vendor files with ?file=<id>.
export async function GET(req: Request, { params }: { params: Promise<{ pid: string }> }) {
  const { pid } = await params;
  const pkg = await prisma.package.findUnique({ where: { id: pid }, include: { submittal: true, files: true } });
  if (!pkg) return new Response("Not found", { status: 404 });
  await requireProject(pkg.submittal.projectId);
  const fileId = new URL(req.url).searchParams.get("file");
  const f = fileId ? pkg.files.find((x) => x.id === fileId) : null;
  const key = f ? f.fileKey : pkg.mergedFileKey;
  if (!key) return new Response("Not found", { status: 404 });
  const name = f ? f.fileName : key.split("/").pop()!.replace(/^[0-9a-f-]{36}-/, "");
  const inline = new URL(req.url).searchParams.get("inline") === "1";
  return new Response(new Uint8Array(await getFile(key)), {
    headers: {
      "Content-Type": name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`,
    },
  });
}
