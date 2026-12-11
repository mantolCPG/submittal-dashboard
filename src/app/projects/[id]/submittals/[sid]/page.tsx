import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { FORMA_COLUMNS, makeManagerResolver } from "@/lib/forma";
import { updateSubmittal } from "@/app/actions/submittals";

const DATE_KEYS = new Set(["submitterDueDate", "managerDueDate", "requiredDate", "requiredApprovalDate", "requiredOnJobSiteDate"]);

export default async function EditSubmittal({ params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  await requireProject(id, "ADMIN");
  const s = await prisma.requiredSubmittal.findUnique({ where: { id: sid, projectId: id } });
  if (!s) notFound();
  const types = await prisma.submittalType.findMany({ orderBy: { sortOrder: "asc" } });
  const resolve = makeManagerResolver(await prisma.costCodeCsi.findMany(), await prisma.costCodeAssignment.findMany({ where: { projectId: id } }));
  const mapped = resolve(s.specSection);
  const val = (k: string) => {
    const v = (s as Record<string, unknown>)[k];
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return v == null ? "" : String(v);
  };

  return (
    <form action={updateSubmittal.bind(null, id, sid)} className="card max-w-3xl space-y-4 p-5">
      <h2 className="font-semibold">Edit required submittal</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {FORMA_COLUMNS.map((c) => (
          <div key={c.key} className={c.key === "title" || c.key === "description" ? "sm:col-span-2" : ""}>
            <label className="label">{c.header}</label>
            {c.key === "type" ? (
              <select name="type" defaultValue={s.type} className="input">
                {!types.some((t) => t.formaName === s.type) && <option value={s.type}>{s.type || "(none)"}</option>}
                {types.map((t) => <option key={t.id} value={t.formaName}>{t.formaName}</option>)}
              </select>
            ) : c.key === "priority" ? (
              <select name="priority" defaultValue={s.priority} className="input">
                {["Low", "Normal", "High"].map((p) => <option key={p}>{p}</option>)}
              </select>
            ) : (
              <input
                name={c.key}
                defaultValue={val(c.key)}
                type={DATE_KEYS.has(c.key) ? "date" : c.key === "leadTimeDays" ? "number" : "text"}
                className="input"
                placeholder={c.key === "manager" ? mapped.agent?.agentEmail ?? "No purchasing agent mapped" : undefined}
              />
            )}
            {c.key === "manager" && (
              <p className="mt-1 text-xs text-slate-500">
                Leave blank to use the cost code map
                {mapped.costCode ? ` (cost code ${mapped.costCode}: ${mapped.agent?.agentEmail || "no agent assigned"})` : " (no cost code covers this section)"}.
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <button className="btn-primary">Save</button>
        <Link className="btn" href={`/projects/${id}`}>Cancel</Link>
      </div>
    </form>
  );
}
