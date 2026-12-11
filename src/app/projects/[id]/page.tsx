import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { loadManagerResolver } from "@/lib/forma";
import { CostCodePicker } from "@/components/CostCodePicker";
import { UploadForm } from "@/components/UploadForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { uploadSubmittalList, deleteSubmittal, deleteAllSubmittals } from "@/app/actions/submittals";

export default async function RequiredSubmittals({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { isAdmin } = await requireProject(id);
  const [subs, resolve] = await Promise.all([
    prisma.requiredSubmittal.findMany({
      where: { projectId: id },
      orderBy: { sortOrder: "asc" },
      include: { packages: { orderBy: { revision: "desc" }, take: 1, select: { revision: true, createdAt: true } } },
    }),
    loadManagerResolver(id),
  ]);
  const rows = subs.map((s) => ({ ...s, mgr: resolve(s) }));
  const missing = rows.filter((r) => !r.mgr.value).length;
  const toPick = rows.filter((r) => r.mgr.source === "choose").length;

  return (
    <div className="space-y-5">
      {isAdmin && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="card p-4">
            <h3 className="font-semibold">Pick from the CSI list</h3>
            <p className="mt-1 text-sm text-slate-600">Tick spec sections and submittal types, like the V3 generator.</p>
            <Link href={`/projects/${id}/select`} className="btn-primary mt-3">Open selector</Link>
          </div>
          <div className="card p-4">
            <h3 className="font-semibold">Upload a list</h3>
            <p className="mt-1 text-sm text-slate-600">
              .xlsx or .csv with the Forma headings (a V3 workbook works too).{" "}
              <a className="text-brand-700 underline" href="/api/samples/required-submittals">Sample file</a>
            </p>
            <div className="mt-3"><UploadForm action={uploadSubmittalList.bind(null, id)} /></div>
          </div>
          <div className="card p-4">
            <h3 className="font-semibold">Export to Autodesk Forma</h3>
            <p className="mt-1 text-sm text-slate-600">
              Import it in Forma under Submittals &gt; Import items. Each row becomes a draft submittal.
            </p>
            <a href={`/api/projects/${id}/forma-export`} className="btn-primary mt-3">Download Forma import (.xlsx)</a>
            {missing > 0 && (
              <p className="mt-2 text-sm text-amber-700">
                {missing} row{missing === 1 ? " has" : "s have"} no Manager email
                {toPick > 0 ? `; ${toPick} need a cost code picked below` : ""}. Fix the rest under{" "}
                <Link className="underline" href="/admin/cost-codes">Cost codes</Link> or{" "}
                <Link className="underline" href="/admin/purchasers">Purchasers</Link>.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="card overflow-x-auto">
        <div className="flex items-center justify-between px-3 py-2">
          <div className="text-sm text-slate-600">{rows.length} required submittals</div>
          {isAdmin && rows.length > 0 && (
            <form action={deleteAllSubmittals.bind(null, id)}><ConfirmButton label="Clear list" confirmLabel="Delete all rows" /></form>
          )}
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>Spec section</th><th>Title</th><th>Type</th><th>Manager (purchasing agent)</th><th>Responsible contractor</th><th>Latest package</th><th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap font-mono text-xs">{r.specSection}{r.subSpecSection && <span className="text-slate-500"> / {r.subSpecSection}</span>}</td>
                <td>
                  <div className="font-medium">{r.title}</div>
                  {r.description && <div className="text-xs text-slate-500">{r.description}</div>}
                </td>
                <td className="whitespace-nowrap">{r.type}</td>
                <td>
                  {r.mgr.source === "choose" ? (
                    isAdmin ? (
                      <CostCodePicker projectId={id} submittalId={r.id} candidates={r.mgr.candidates} />
                    ) : (
                      <span className="pill bg-amber-100 text-amber-800">Cost code not picked yet</span>
                    )
                  ) : (
                    <div>
                      <div className="text-slate-900">{r.mgr.name || "—"}</div>
                      <div className="text-xs text-slate-500">
                        {r.mgr.source === "override" ? "Set manually" : r.mgr.costCode ? `Cost code ${r.mgr.costCode}` : ""}
                        {r.mgr.value && r.mgr.value !== r.mgr.name ? ` · ${r.mgr.value}` : ""}
                      </div>
                      {r.mgr.problem && <span className="pill mt-1 bg-amber-100 text-amber-800">{r.mgr.problem}</span>}
                    </div>
                  )}
                </td>
                <td>{r.responsibleContractor}</td>
                <td className="whitespace-nowrap">
                  {r.packages[0] ? <span className="pill bg-green-100 text-green-800">Rev {r.packages[0].revision}</span> : <span className="text-slate-400">None</span>}
                </td>
                <td className="whitespace-nowrap text-right">
                  <Link className="btn" href={`/projects/${id}/submittals/${r.id}/build`}>Build package</Link>{" "}
                  {isAdmin && (
                    <>
                      <Link className="btn" href={`/projects/${id}/submittals/${r.id}`}>Edit</Link>
                      <form action={deleteSubmittal.bind(null, id, r.id)} className="inline"><ConfirmButton label="Delete" /></form>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="py-10 text-center text-slate-500">No required submittals yet.{isAdmin && " Pick from the CSI list or upload a list above."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
