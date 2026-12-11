import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { createProject } from "@/app/actions/projects";
import { MARKETS } from "@/lib/markets";
import { ScanButton } from "@/components/ScanButton";
import { ProjectTable, type ProjectRow } from "@/components/ProjectTable";

export default async function SubmittalsHome() {
  const user = await requireUser();
  const canCreate = user.isCompanyAdmin || user.role === "PROJECT_ADMIN";
  const projects = await prisma.project.findMany({
    where: user.isCompanyAdmin ? {} : { members: { some: { userId: user.id } } },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { submittals: true, members: true } } },
  });
  const ids = projects.map((p) => p.id);
  const built = await prisma.package.groupBy({ by: ["submittalId"], where: { submittal: { projectId: { in: ids } } }, _max: { createdAt: true } });
  const subs = await prisma.requiredSubmittal.findMany({ where: { projectId: { in: ids } }, select: { id: true, projectId: true } });
  const projOf = new Map(subs.map((s) => [s.id, s.projectId]));
  const done = new Map<string, number>();
  const last = new Map<string, Date>();
  for (const b of built) {
    const pid = projOf.get(b.submittalId);
    if (!pid) continue;
    done.set(pid, (done.get(pid) ?? 0) + 1);
    const t = b._max.createdAt;
    if (t && (!last.get(pid) || t > last.get(pid)!)) last.set(pid, t);
  }
  const rows: ProjectRow[] = projects.map((p) => ({
    id: p.id,
    name: p.name,
    number: p.number,
    market: p.market,
    submittals: p._count.submittals,
    packaged: done.get(p.id) ?? 0,
    members: p._count.members,
    created: p.createdAt.toISOString(),
    lastActivity: last.get(p.id)?.toISOString() ?? null,
  }));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-slate-500"><a href="/" className="hover:text-white">Home</a> / <a href="/purchasing" className="hover:text-white">Purchasing</a> / Submittals</div>
          <h1 className="mt-1 text-3xl font-semibold text-white">Submittals</h1>
          <p className="mt-1 text-sm text-slate-500">Pick a project to build submittal packages or export its Forma log.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
        <form action="/find" className="relative">
          <input name="q" className="input w-64" placeholder="Find a package by ID..." />
        </form>
        <ScanButton />
        {canCreate && (
          <details className="group relative">
            <summary className="btn-primary cursor-pointer list-none px-4 py-2">+ New project</summary>
            <div className="card absolute right-0 z-20 mt-2 w-80 p-4">
              <form action={createProject} className="space-y-2.5">
                <input name="name" required className="input" placeholder="Project name" />
                <input name="number" className="input" placeholder="Project number" />
                <select name="market" required defaultValue="" className="input">
                  <option value="" disabled>CPG market</option>
                  {MARKETS.map((m) => <option key={m}>{m}</option>)}
                </select>
                <button className="btn-primary w-full py-2">Create project</button>
              </form>
            </div>
          </details>
        )}
        </div>
      </div>

      {(projects.length > 0 || canCreate) && <ProjectTable rows={rows} markets={MARKETS} />}

      {projects.length === 0 && !canCreate && (
        <div className="card p-10 text-center text-slate-500">You have not been added to a project yet. Ask a project admin to invite you.</div>
      )}
    </div>
  );
}
