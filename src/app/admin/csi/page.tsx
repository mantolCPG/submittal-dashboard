import { prisma } from "@/lib/db";
import { UploadForm } from "@/components/UploadForm";
import { saveCsi, toggleCsi, uploadCsi } from "@/app/actions/admin";

export default async function CsiAdmin({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const sections = await prisma.csiSection.findMany({
    where: q ? { OR: [{ code: { contains: q } }, { title: { contains: q, mode: "insensitive" } }, { division: { contains: q, mode: "insensitive" } }] } : {},
    orderBy: { sortOrder: "asc" },
  });
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="card overflow-x-auto">
        <form className="flex gap-2 p-3">
          <input name="q" defaultValue={q} className="input max-w-xs" placeholder="Search code, title or division" />
          <button className="btn">Search</button>
          <span className="ml-auto self-center text-sm text-slate-500">{sections.length} sections</span>
        </form>
        <table className="table">
          <thead><tr><th>Division</th><th>Code</th><th>Title</th><th>Scope</th><th>In selector</th></tr></thead>
          <tbody>
            {sections.map((s) => (
              <tr key={s.id} className={s.active ? "" : "opacity-50"}>
                <td className="text-xs text-slate-600">{s.division}</td>
                <td className="whitespace-nowrap font-mono text-xs">{s.code}</td>
                <td>{s.title}</td>
                <td className="text-xs text-slate-600">{s.scope}</td>
                <td>
                  <form action={toggleCsi.bind(null, s.id, !s.active)}>
                    <button className="text-xs text-brand-700 underline">{s.active ? "Shown" : "Hidden"}</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <aside className="space-y-4">
        <div className="card p-4">
          <h3 className="font-semibold">Upload CSI list</h3>
          <p className="mt-1 text-sm text-slate-600">
            Columns: CSI Division / Category, Spec Section, Section Title, Scope Description. The V3 workbook works as is.{" "}
            <a className="text-brand-700 underline" href="/api/samples/csi">Sample file</a>
          </p>
          <div className="mt-3"><UploadForm action={uploadCsi} /></div>
        </div>
        <div className="card p-4">
          <h3 className="font-semibold">Add or edit a section</h3>
          <p className="mt-1 text-xs text-slate-500">An existing code is updated in place.</p>
          <form action={saveCsi} className="mt-3 space-y-2">
            <input name="code" className="input" placeholder="Code, e.g. 09 21 16" required />
            <input name="division" className="input" placeholder="Division, e.g. 09 Finishes" />
            <input name="title" className="input" placeholder="Title" required />
            <input name="scope" className="input" placeholder="Scope description" />
            <button className="btn-primary">Save</button>
          </form>
        </div>
      </aside>
    </div>
  );
}
