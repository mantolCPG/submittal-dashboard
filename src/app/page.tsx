import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { createProject } from "@/app/actions/projects";
import { MARKETS } from "@/lib/markets";

export default async function Home() {
  const user = await requireUser();
  const projects = await prisma.project.findMany({
    where: user.isCompanyAdmin ? {} : { members: { some: { userId: user.id } } },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { submittals: true, members: true } } },
  });
  const built = await prisma.package.groupBy({ by: ["submittalId"], where: { submittal: { projectId: { in: projects.map((p) => p.id) } } } });
  const builtBySub = new Set(built.map((b) => b.submittalId));
  const subs = await prisma.requiredSubmittal.findMany({ where: { projectId: { in: projects.map((p) => p.id) } }, select: { id: true, projectId: true } });
  const done = new Map<string, number>();
  for (const s of subs) if (builtBySub.has(s.id)) done.set(s.projectId, (done.get(s.projectId) ?? 0) + 1);

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-white">Projects</h1>
          <p className="mt-1 text-sm text-slate-500">Pick a project to build submittal packages or export its Forma log.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => {
          const total = p._count.submittals;
          const n = done.get(p.id) ?? 0;
          const pct = total ? Math.round((n / total) * 100) : 0;
          return (
            <Link key={p.id} href={`/projects/${p.id}`} className="card group block p-5 transition hover:-translate-y-0.5 hover:shadow-[inset_0_0_0_0.5px_rgb(255_255_255/0.2),0_30px_60px_-30px_rgb(10_132_255/0.35)]">
              <div className="text-[12px] font-medium text-slate-500">{[p.number, p.market].filter(Boolean).join("  ·  ") || "Project"}</div>
              <div className="mt-1 text-lg font-semibold text-white">{p.name}</div>
              <div className="mt-5 flex items-baseline gap-1.5">
                <span className="text-2xl font-semibold text-white tabular-nums">{n}</span>
                <span className="text-sm text-slate-500">of {total} submittals packaged</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/8">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "linear-gradient(90deg, #0a84ff, #5e5ce6)" }} />
              </div>
              <div className="mt-4 flex items-center justify-between text-[12px] text-slate-500">
                <span>{p._count.members} member{p._count.members === 1 ? "" : "s"}</span>
                <span className="text-brand-700 opacity-0 transition group-hover:opacity-100">Open →</span>
              </div>
            </Link>
          );
        })}

        {user.isCompanyAdmin && (
          <div className="card p-5" style={{ background: "rgb(255 255 255 / 0.02)", boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 0.08)" }}>
            <div className="text-lg font-semibold text-white">New project</div>
            <form action={createProject} className="mt-4 space-y-2.5">
              <input name="name" required className="input" placeholder="Project name" />
              <div className="grid grid-cols-2 gap-2.5">
                <input name="number" className="input" placeholder="Number" />
                <select name="market" required defaultValue="" className="input">
                  <option value="" disabled>CPG market</option>
                  {MARKETS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </div>
              <button className="btn-primary w-full py-2">Create project</button>
            </form>
          </div>
        )}
      </div>

      {projects.length === 0 && !user.isCompanyAdmin && (
        <div className="card p-10 text-center text-slate-500">You have not been added to a project yet. Ask a project admin to invite you.</div>
      )}
    </div>
  );
}
