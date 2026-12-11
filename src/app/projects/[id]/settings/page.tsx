import { requireProject } from "@/lib/session";
import { updateProject, deleteProject } from "@/app/actions/projects";
import { ConfirmButton } from "@/components/ConfirmButton";
import { prisma } from "@/lib/db";
import { setProjectCover } from "@/app/actions/covers";
import { MARKETS } from "@/lib/markets";

export default async function Settings({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project, user } = await requireProject(id, "ADMIN");
  const covers = await prisma.coverTemplate.findMany({ orderBy: { createdAt: "desc" } });
  const d = (v: Date | null) => (v ? v.toISOString().slice(0, 10) : "");
  return (
    <div className="max-w-2xl space-y-6">
      <form action={updateProject.bind(null, id)} className="card grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Project details</h2>
        <div><label className="label">Project name</label><input name="name" defaultValue={project.name} className="input" required /></div>
        <div><label className="label">Project number</label><input name="number" defaultValue={project.number} className="input" /></div>
        <div><label className="label">CPG market</label><select name="market" defaultValue={project.market} className="input">
          <option value="">Choose a market</option>
          {[...MARKETS, ...(project.market && !(MARKETS as readonly string[]).includes(project.market) ? [project.market] : [])].map((m) => <option key={m}>{m}</option>)}
        </select></div>
        <div><label className="label">Prepared by</label><input name="preparedBy" defaultValue={project.preparedBy} className="input" /></div>
        <div><label className="label">Target submittal start</label><input name="targetStart" type="date" defaultValue={d(project.targetStart)} className="input" /></div>
        <div><label className="label">Default review cycle (days)</label><input name="reviewCycleDays" type="number" defaultValue={project.reviewCycleDays} className="input" /></div>
        <div>
          <label className="label">Default priority</label>
          <select name="defaultPriority" defaultValue={project.defaultPriority} className="input">
            {["Low", "Normal", "High"].map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2"><button className="btn-primary">Save</button></div>
      </form>

      <form action={setProjectCover.bind(null, id)} className="card space-y-3 p-5">
        <h2 className="font-semibold">Cover page</h2>
        <select name="coverTemplateId" defaultValue={project.coverTemplateId ?? ""} className="input">
          <option value="">Built-in cover page</option>
          {covers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <p className="text-xs text-slate-500">Company admins upload cover page templates under Cover pages.</p>
        <button className="btn-primary">Save</button>
      </form>

      {user.isCompanyAdmin && (
        <form action={deleteProject.bind(null, id)} className="card p-5">
          <h2 className="font-semibold text-red-700">Delete project</h2>
          <p className="mt-1 text-sm text-slate-600">Removes the project, its required submittals and every package in its library.</p>
          <div className="mt-3"><ConfirmButton label="Delete this project" confirmLabel="Yes, delete it" className="btn" /></div>
        </form>
      )}
    </div>
  );
}
