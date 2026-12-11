import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ScanButton } from "@/components/ScanButton";

/** Company-wide package search by package ID, submittal number, title or vendor. */
export default async function Find({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const q = ((await searchParams).q ?? "").trim();
  const access = user.isCompanyAdmin ? {} : { members: { some: { userId: user.id } } };
  const terms = q.split(/\s+/).filter(Boolean).slice(0, 6);
  const results = q
    ? await prisma.package.findMany({
        where: {
          submittal: { project: access },
          AND: terms.map((t) => ({
            OR: [
              { code: { contains: t, mode: "insensitive" as const } },
              { vendor: { contains: t, mode: "insensitive" as const } },
              { submittal: { title: { contains: t, mode: "insensitive" as const } } },
              { submittal: { specSection: { contains: t, mode: "insensitive" as const } } },
              { submittal: { project: { name: { contains: t, mode: "insensitive" as const } } } },
              { submittal: { project: { number: { contains: t, mode: "insensitive" as const } } } },
            ],
          })),
        },
        include: { submittal: { include: { project: true, packages: { select: { revision: true }, orderBy: { revision: "desc" }, take: 1 } } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold text-white">Find a package</h1>
        <p className="mt-1 text-sm text-slate-500">Search every project by package ID (e.g. CPG-24117-334900-01-R1), spec section, title, vendor or project.</p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <form action="/find" className="flex min-w-64 flex-1 gap-2.5">
          <input name="q" defaultValue={q} className="input flex-1" placeholder="Package ID, spec section, title, vendor..." autoFocus />
          <button className="btn-primary px-5">Search</button>
        </form>
        <ScanButton />
      </div>
      {q && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[12px] text-slate-500">
              <tr className="border-b border-white/8">
                <th className="px-4 py-2.5 font-medium">Package ID</th>
                <th className="px-4 py-2.5 font-medium">Submittal</th>
                <th className="px-4 py-2.5 font-medium">Project</th>
                <th className="px-4 py-2.5 font-medium">Vendor</th>
                <th className="px-4 py-2.5 font-medium">Built</th>
              </tr>
            </thead>
            <tbody>
              {results.map((p) => {
                const latest = p.submittal.packages[0]?.revision ?? p.revision;
                return (
                  <tr key={p.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <Link href={`/projects/${p.submittal.projectId}/library/${p.id}`} className="font-mono text-[13px] font-medium text-white hover:text-brand-700">{p.code ?? `Rev ${p.revision}`}</Link>
                      {latest > p.revision && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[11px] text-red-800">Superseded</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-800">{p.submittal.specSection} · {p.submittal.title} <span className="text-slate-500">· Rev {p.revision}</span></td>
                    <td className="px-4 py-3 text-slate-400">{p.submittal.project.name}</td>
                    <td className="px-4 py-3 text-slate-400">{p.vendor || "-"}</td>
                    <td className="px-4 py-3 text-slate-400">{p.createdAt.toLocaleDateString("en-US")}</td>
                  </tr>
                );
              })}
              {!results.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">No packages match “{q}”.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
