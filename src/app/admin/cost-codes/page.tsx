import Link from "next/link";
import { prisma } from "@/lib/db";
import { UploadForm } from "@/components/UploadForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { uploadCostCodeMaster, uploadCostCodeMap, addCostCodeLink, deleteCostCodeLink, setCostCodePurchaser } from "@/app/actions/costcodes";
import { isUnassigned } from "@/lib/forma";

export default async function CostCodes({ searchParams }: { searchParams: Promise<{ q?: string; div?: string; inactive?: string }> }) {
  const { q = "", div = "", inactive } = await searchParams;
  const [codes, links, purchasers, sections] = await Promise.all([
    prisma.costCode.findMany({
      where: {
        ...(inactive ? {} : { active: true }),
        ...(div ? { division: div } : {}),
        ...(q ? { OR: [{ code: { contains: q } }, { description: { contains: q, mode: "insensitive" } }, { purchaserName: { contains: q, mode: "insensitive" } }] } : {}),
      },
    }),
    prisma.costCodeCsi.findMany({ orderBy: [{ csiCode: "asc" }] }),
    prisma.purchaser.findMany({ orderBy: { name: "asc" } }),
    prisma.csiSection.findMany({ select: { code: true, title: true } }),
  ]);
  codes.sort((a, b) => a.division.localeCompare(b.division) || a.code.localeCompare(b.code, undefined, { numeric: true }));
  const divisions = await prisma.costCode.groupBy({ by: ["division", "divisionTitle"], where: { active: true }, _count: true, orderBy: { division: "asc" } });
  const multi = new Map<string, number>();
  for (const d of divisions) {
    const names = await prisma.costCode.findMany({ where: { division: d.division, active: true }, distinct: ["purchaserName"], select: { purchaserName: true } });
    multi.set(d.division, names.filter((n) => !isUnassigned(n.purchaserName)).length);
  }
  const titles = new Map(sections.map((s) => [s.code.replace(/\s+/g, ""), s.title]));
  const linksByCode = new Map<string, string[]>();
  for (const l of links) linksByCode.set(l.costCode, [...(linksByCode.get(l.costCode) ?? []), l.csiCode]);
  const emails = new Map(purchasers.map((p) => [p.name, p.email]));

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="card p-5">
          <h3 className="font-semibold text-white">How the Manager is chosen</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600">
            <li>A spec section linked to a cost code below uses that cost code&apos;s purchaser.</li>
            <li>Otherwise, if every active cost code in the CSI division has the same purchaser, that purchaser is used.</li>
            <li>Otherwise the project admin picks the cost code on the row once, and the app links that spec section for every later project.</li>
          </ol>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            {divisions.map((d) => (
              <Link
                key={d.division}
                href={`/admin/cost-codes?div=${d.division}`}
                className={`pill ${div === d.division ? "bg-brand-100 text-white" : (multi.get(d.division) ?? 0) > 1 ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}
                title={`${d._count} active codes, ${multi.get(d.division)} purchasers`}
              >
                {d.division} {d.divisionTitle} · {multi.get(d.division)}
              </Link>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">Green: one purchaser, fills in automatically. Amber: several purchasers, picked per spec section. The number is the count of purchasers.</p>
        </div>
        <div className="card p-4">
          <h3 className="font-semibold">Upload cost code master</h3>
          <p className="mt-1 text-sm text-slate-600">The CP Cost Code Master workbook works as is: CP Cost Code, Description, Active, CSI Division, Assigned Purchaser, plus the Personnel Assignments tab.</p>
          <div className="mt-3"><UploadForm action={uploadCostCodeMaster} modes={false} /></div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <form className="flex flex-wrap items-center gap-2 p-3">
          <input name="q" defaultValue={q} className="input max-w-xs" placeholder="Search code, description or purchaser" />
          <input type="hidden" name="div" value={div} />
          <label className="flex items-center gap-1 text-sm text-slate-600"><input type="checkbox" name="inactive" value="1" defaultChecked={!!inactive} /> Include inactive</label>
          <button className="btn">Filter</button>
          {div && <Link className="btn" href="/admin/cost-codes">All divisions</Link>}
          <span className="ml-auto text-sm text-slate-500">{codes.length} cost codes</span>
        </form>
        <table className="table">
          <thead><tr><th>Code</th><th>Description</th><th>Division</th><th>Purchaser</th><th>Spec sections linked</th></tr></thead>
          <tbody>
            {codes.map((c) => (
              <tr key={c.id} className={c.active ? "" : "opacity-50"}>
                <td className="font-mono text-xs">{c.code}</td>
                <td>{c.description}{c.bundle && c.bundle !== c.description && <div className="text-xs text-slate-500">Bundle: {c.bundle}</div>}</td>
                <td className="whitespace-nowrap text-xs text-slate-600">{c.division} {c.divisionTitle}</td>
                <td>
                  <form action={setCostCodePurchaser.bind(null, c.id)} className="flex items-center gap-2">
                    <select name="purchaserName" defaultValue={c.purchaserName} className="input py-1 text-xs">
                      <option value="">Unassigned</option>
                      {!purchasers.some((p) => p.name === c.purchaserName) && c.purchaserName && <option value={c.purchaserName}>{c.purchaserName}</option>}
                      {purchasers.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
                    </select>
                    <button className="btn py-1 text-xs">Save</button>
                  </form>
                  {c.purchaserName && !isUnassigned(c.purchaserName) && !emails.get(c.purchaserName) && <span className="pill mt-1 bg-amber-100 text-amber-800">No email</span>}
                </td>
                <td className="text-xs text-slate-600">{linksByCode.get(c.code)?.map((x) => `${x}${titles.get(x.replace(/\s+/g, "")) ? ` ${titles.get(x.replace(/\s+/g, ""))}` : ""}`).join(", ") ?? ""}</td>
              </tr>
            ))}
            {codes.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-slate-500">No cost codes yet. Upload the cost code master above.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="card overflow-x-auto">
          <div className="px-4 pt-4">
            <h3 className="font-semibold text-white">Spec section links</h3>
            <p className="text-sm text-slate-500">Added automatically when a project admin picks a cost code on a row. You can also add or remove them here.</p>
          </div>
          <table className="table mt-2">
            <thead><tr><th>Spec section</th><th>Section</th><th>Cost code</th><th></th></tr></thead>
            <tbody>
              {links.map((l) => (
                <tr key={l.id}>
                  <td className="font-mono text-xs">{l.csiCode}</td>
                  <td className="text-slate-600">{titles.get(l.csiCode.replace(/\s+/g, "")) ?? <span className="text-xs">All sections starting {l.csiCode}</span>}</td>
                  <td className="font-mono text-xs">{l.costCode}</td>
                  <td><form action={deleteCostCodeLink.bind(null, l.id)}><ConfirmButton label="Remove" /></form></td>
                </tr>
              ))}
              {links.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-500">No links yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <aside className="space-y-4">
          <form action={addCostCodeLink} className="card space-y-2 p-4">
            <h3 className="font-semibold">Add a link</h3>
            <input name="csiCode" className="input" placeholder="Spec section, e.g. 09 21 16" required />
            <input name="costCode" className="input" placeholder="Cost code" required />
            <button className="btn-primary">Add</button>
          </form>
          <div className="card p-4">
            <h3 className="font-semibold">Upload links</h3>
            <p className="mt-1 text-sm text-slate-600">Columns: Cost Code, CSI Code. <a className="text-brand-700 underline" href="/api/samples/cost-code-csi">Sample file</a></p>
            <div className="mt-3"><UploadForm action={uploadCostCodeMap} /></div>
          </div>
        </aside>
      </div>
    </div>
  );
}
