import { prisma } from "@/lib/db";
import { getFile } from "@/lib/storage";
import { templateFieldNames, COVER_FIELDS } from "@/lib/pdf";
import { UploadForm } from "@/components/UploadForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { uploadCover, saveCoverMap, deleteCover } from "@/app/actions/covers";

export default async function Covers() {
  const covers = await prisma.coverTemplate.findMany({ orderBy: { createdAt: "desc" }, include: { _count: { select: { projects: true } } } });
  const withFields = await Promise.all(
    covers.map(async (c) => ({ ...c, fields: await templateFieldNames(new Uint8Array(await getFile(c.fileKey))).catch(() => [] as string[]) })),
  );
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        {withFields.map((c) => {
          const map = c.fieldMap as Record<string, string>;
          return (
            <div key={c.id} className="card p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">{c.name}</h3>
                <span className="text-xs text-slate-500">Used by {c._count.projects} project{c._count.projects === 1 ? "" : "s"}</span>
              </div>
              {c.fields.length === 0 ? (
                <p className="mt-2 text-sm text-amber-700">This PDF has no form fields, so the app cannot fill it. Projects using it fall back to the built-in cover.</p>
              ) : (
                <form action={saveCoverMap.bind(null, c.id)} className="mt-3 space-y-2">
                  <p className="text-sm text-slate-600">Choose what the app writes into each form field.</p>
                  <table className="table">
                    <thead><tr><th>PDF form field</th><th>Filled with</th></tr></thead>
                    <tbody>
                      {c.fields.map((f) => (
                        <tr key={f}>
                          <td className="font-mono text-xs">{f}</td>
                          <td>
                            <select name={`f:${f}`} defaultValue={map[f] ?? ""} className="input">
                              <option value="">(leave blank)</option>
                              {COVER_FIELDS.map((cf) => <option key={cf.key} value={cf.key}>{cf.label}</option>)}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button className="btn-primary">Save mapping</button>
                </form>
              )}
              <form action={deleteCover.bind(null, c.id)} className="mt-3"><ConfirmButton label="Delete template" /></form>
            </div>
          );
        })}
        {covers.length === 0 && (
          <div className="card p-6 text-sm text-slate-600">
            No templates yet. Projects use the built-in cover page until you upload one.
          </div>
        )}
      </div>
      <aside className="card h-fit p-4">
        <h3 className="font-semibold">Upload a cover page</h3>
        <p className="mt-1 text-sm text-slate-600">
          A fillable PDF. To make one from your Word cover: save as PDF, open in Acrobat, choose Prepare Form, and name the fields (for example Project Name, Submittal No, Revision, Summary).
        </p>
        <div className="mt-3">
          <UploadForm action={uploadCover} accept=".pdf" modes={false}>
            <input name="name" className="input" placeholder="Template name" />
          </UploadForm>
        </div>
      </aside>
    </div>
  );
}
