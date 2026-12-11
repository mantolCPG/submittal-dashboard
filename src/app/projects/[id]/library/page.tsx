import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";

export default async function Library({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; all?: string }> }) {
  const { id } = await params;
  const { q = "", all } = await searchParams;
  await requireProject(id);
  const packages = await prisma.package.findMany({
    where: {
      submittal: {
        projectId: id,
        ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { specSection: { contains: q } }] } : {}),
      },
    },
    include: { submittal: true, createdBy: true, _count: { select: { pages: { where: { status: { in: ["changed", "new", "unreadable"] } } } } } },
    orderBy: [{ createdAt: "desc" }],
  });
  // By default show only the latest revision of each submittal.
  const seen = new Set<string>();
  const rows = all ? packages : packages.filter((p) => (seen.has(p.submittalId) ? false : (seen.add(p.submittalId), true)));

  return (
    <div className="space-y-3">
      <form className="flex items-center gap-2">
        <input name="q" defaultValue={q} className="input max-w-xs" placeholder="Search title or spec section" />
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="all" value="1" defaultChecked={!!all} /> All revisions</label>
        <button className="btn">Filter</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Spec section</th><th>Submittal</th><th>Rev</th><th>Pages</th><th>Flagged</th><th>Vendor</th><th>Built</th><th></th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap font-mono text-xs">{p.submittal.specSection}</td>
                <td><Link className="font-medium text-brand-700 hover:underline" href={`/projects/${id}/library/${p.id}`}>{p.submittal.title}</Link></td>
                <td>{p.revision}</td>
                <td>{p.pageCount}</td>
                <td>{p.revision > 0 ? <span className="pill bg-red-100 text-red-800">{p._count.pages}</span> : "—"}</td>
                <td>{p.vendor}</td>
                <td className="whitespace-nowrap text-xs text-slate-500">{p.createdAt.toLocaleDateString()} · {p.createdBy.name ?? p.createdBy.email}</td>
                <td className="whitespace-nowrap text-right"><a className="btn" href={`/api/files/${p.id}`}>Download PDF</a></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="py-10 text-center text-slate-500">No packages yet. Use Build package on a required submittal.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
