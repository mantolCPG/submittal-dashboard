import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { FORMA_COLUMNS, loadManagerResolver } from "@/lib/forma";
import { updateSubmittal } from "@/app/actions/submittals";

const DATE_KEYS = new Set(["submitterDueDate", "managerDueDate", "requiredDate", "requiredApprovalDate", "requiredOnJobSiteDate"]);

export default async function EditSubmittal({ params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  await requireProject(id, "ADMIN");
  const s = await prisma.requiredSubmittal.findUnique({ where: { id: sid, projectId: id } });
  if (!s) notFound();
  const types = await prisma.submittalType.findMany({ orderBy: { sortOrder: "asc" } });
  const mapped = (await loadManagerResolver(id))({ ...s, manager: "" });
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
                placeholder={c.key === "manager" ? mapped.value || "No purchasing agent found" : undefined}
              />
            )}
            {c.key === "manager" && (
              <p className="mt-1 text-xs text-slate-500">
                Leave blank to use the cost code master
                {mapped.costCode ? ` (cost code ${mapped.costCode}: ${mapped.name || "no purchaser"}${mapped.value ? `, ${mapped.value}` : ""})` : mapped.source === "choose" ? " (pick a cost code on the list)" : ` (${mapped.problem ?? "no cost code found"})`}.
              </p>
            )}
          </div>
        ))}
      </div>
      <div>
        <label className="label">Cost code (not exported; decides the Manager)</label>
        <input name="costCode" defaultValue={s.costCode} className="input max-w-xs" placeholder="Blank = use the cost code master" />
      </div>
      <div className="flex gap-2">
        <button className="btn-primary">Save</button>
        <Link className="btn" href={`/projects/${id}`}>Cancel</Link>
      </div>
    </form>
  );
}
