import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { UploadForm } from "@/components/UploadForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { uploadAgents, saveAgent, deleteAgent } from "@/app/actions/costcodes";

export default async function ProjectCostCodes({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireProject(id, "ADMIN");
  const [agents, links] = await Promise.all([
    prisma.costCodeAssignment.findMany({ where: { projectId: id }, orderBy: { costCode: "asc" } }),
    prisma.costCodeCsi.findMany({ orderBy: { csiCode: "asc" } }),
  ]);
  const csiFor = new Map<string, string[]>();
  for (const l of links) csiFor.set(l.costCode, [...(csiFor.get(l.costCode) ?? []), l.csiCode]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Cost code</th><th>Description</th><th>Purchasing agent</th><th>Email (goes in Forma Manager)</th><th>CSI sections covered</th><th></th></tr></thead>
          <tbody>
            {agents.map((a) => (
              <tr key={a.id}>
                <td className="font-mono text-xs">{a.costCode}</td>
                <td>{a.description}</td>
                <td>{a.agentName}</td>
                <td>{a.agentEmail || <span className="pill bg-amber-100 text-amber-800">Missing</span>}</td>
                <td className="text-xs text-slate-600">{csiFor.get(a.costCode)?.join(", ") ?? <span className="text-amber-700">Not in cost code map</span>}</td>
                <td><form action={deleteAgent.bind(null, id, a.id)}><ConfirmButton label="Delete" /></form></td>
              </tr>
            ))}
            {agents.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-slate-500">No purchasing agent assignments yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <aside className="space-y-4">
        <div className="card p-4">
          <h3 className="font-semibold">Upload assignments</h3>
          <p className="mt-1 text-sm text-slate-600">
            Columns: Cost Code, Description, Purchasing Agent, Email. <a className="text-brand-700 underline" href="/api/samples/purchasing-agents">Sample file</a>
          </p>
          <div className="mt-3"><UploadForm action={uploadAgents.bind(null, id)} /></div>
        </div>
        <div className="card p-4">
          <h3 className="font-semibold">Add or update one</h3>
          <form action={saveAgent.bind(null, id)} className="mt-3 space-y-2">
            <input name="costCode" className="input" placeholder="Cost code" required />
            <input name="description" className="input" placeholder="Description" />
            <input name="agentName" className="input" placeholder="Purchasing agent name" />
            <input name="agentEmail" type="email" className="input" placeholder="Email" />
            <button className="btn-primary">Save</button>
          </form>
        </div>
        <p className="text-xs text-slate-500">
          Which CSI sections each cost code covers is set company-wide on the <Link className="underline" href="/admin/cost-codes">cost code map</Link>.
        </p>
      </aside>
    </div>
  );
}
