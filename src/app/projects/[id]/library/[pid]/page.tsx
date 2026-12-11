import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { submittalNumber } from "@/lib/packages";
import { updatePackageCover } from "@/app/actions/packages";

const STATUS: Record<string, { label: string; cls: string }> = {
  unchanged: { label: "Unchanged", cls: "bg-slate-100 text-slate-600" },
  changed: { label: "Revised", cls: "bg-red-100 text-red-800" },
  new: { label: "New", cls: "bg-red-100 text-red-800" },
  unreadable: { label: "Changed (check by eye)", cls: "bg-amber-100 text-amber-800" },
};

export default async function PackagePage({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  await requireProject(id);
  const p = await prisma.package.findUnique({
    where: { id: pid },
    include: { submittal: true, createdBy: true, files: { orderBy: { sortOrder: "asc" } }, pages: { orderBy: { pageNumber: "asc" } } },
  });
  if (!p || p.submittal.projectId !== id) notFound();
  const num = await submittalNumber(p.submittal);
  const removed = (p.removedPages as { pageNumber: number; sourceFile: string; preview: string }[]) ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-slate-500">{num} · {p.submittal.type}</div>
          <h2 className="text-lg font-semibold">{p.submittal.title} · Rev {p.revision}</h2>
          <div className="text-sm text-slate-500">Built {p.createdAt.toLocaleString()} by {p.createdBy.name ?? p.createdBy.email} · {p.pageCount} pages plus cover</div>
        </div>
        <div className="flex gap-2">
          <a className="btn" href={`/api/files/${p.id}?inline=1`} target="_blank">Open PDF</a>
          <a className="btn-primary" href={`/api/files/${p.id}`}>Download PDF</a>
          <Link className="btn" href={`/projects/${id}/submittals/${p.submittalId}/build`}>Upload a revision</Link>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="card overflow-hidden">
          <iframe src={`/api/files/${p.id}?inline=1`} className="h-[720px] w-full" title="Package preview" />
        </div>
        <div className="space-y-5">
          <form action={updatePackageCover.bind(null, id, p.id)} className="card space-y-3 p-4">
            <h3 className="font-semibold">Cover page</h3>
            <div><label className="label">Vendor / subcontractor</label><input name="vendor" defaultValue={p.vendor} className="input" /></div>
            {p.revision > 0 && (
              <div>
                <label className="label">Revision summary</label>
                <textarea name="changeSummary" defaultValue={p.changeSummary} rows={6} className="input" />
              </div>
            )}
            {p.revision === 0 && <input type="hidden" name="changeSummary" value={p.changeSummary} />}
            <div><label className="label">Remarks</label><textarea name="remarks" defaultValue={p.remarks} rows={3} className="input" /></div>
            <button className="btn-primary">Save and rebuild PDF</button>
          </form>

          <div className="card p-4">
            <h3 className="font-semibold">Sheets</h3>
            <table className="table mt-2">
              <thead><tr><th>#</th><th>File</th><th>Status</th></tr></thead>
              <tbody>
                {p.pages.map((pg) => (
                  <tr key={pg.id}>
                    <td>{pg.pageNumber}</td>
                    <td className="max-w-[160px] truncate text-xs" title={pg.sourceFile}>{pg.sourceFile}</td>
                    <td>
                      <span className={`pill ${STATUS[pg.status]?.cls ?? ""}`}>{p.revision === 0 ? "Original" : STATUS[pg.status]?.label ?? pg.status}</span>
                      {pg.status === "changed" && pg.matchedPage && <span className="ml-1 text-xs text-slate-400">was {pg.matchedPage}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {removed.length > 0 && (
              <p className="mt-3 text-sm text-slate-600">
                Removed from prior revision: {removed.map((r) => `sheet ${r.pageNumber} (${r.sourceFile})`).join(", ")}.
              </p>
            )}
          </div>

          <div className="card p-4">
            <h3 className="font-semibold">Original vendor files</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {p.files.map((f) => (
                <li key={f.id}><a className="text-brand-700 hover:underline" href={`/api/files/${p.id}?file=${f.id}`}>{f.fileName}</a></li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
