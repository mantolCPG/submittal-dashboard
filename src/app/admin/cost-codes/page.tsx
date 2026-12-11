import { prisma } from "@/lib/db";
import { UploadForm } from "@/components/UploadForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { uploadCostCodeMap, addCostCodeLink, deleteCostCodeLink } from "@/app/actions/costcodes";

export default async function CostCodeMap() {
  const links = await prisma.costCodeCsi.findMany({ orderBy: [{ costCode: "asc" }, { csiCode: "asc" }] });
  const titles = new Map((await prisma.csiSection.findMany()).map((s) => [s.code.replace(/\s+/g, ""), s.title]));
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Cost code</th><th>CSI code</th><th>Section</th><th></th></tr></thead>
          <tbody>
            {links.map((l) => (
              <tr key={l.id}>
                <td className="font-mono text-xs">{l.costCode}</td>
                <td className="font-mono text-xs">{l.csiCode}</td>
                <td className="text-slate-600">{titles.get(l.csiCode.replace(/\s+/g, "")) ?? <span className="text-xs">All sections starting {l.csiCode}</span>}</td>
                <td><form action={deleteCostCodeLink.bind(null, l.id)}><ConfirmButton label="Delete" /></form></td>
              </tr>
            ))}
            {links.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-slate-500">No cost code map yet. Upload one on the right.</td></tr>}
          </tbody>
        </table>
      </div>
      <aside className="space-y-4">
        <div className="card p-4">
          <h3 className="font-semibold">Upload cost code to CSI map</h3>
          <p className="mt-1 text-sm text-slate-600">
            Columns: Cost Code, CSI Code. A CSI cell can hold several codes separated by commas, or a division prefix like &quot;09&quot;.{" "}
            <a className="text-brand-700 underline" href="/api/samples/cost-code-csi">Sample file</a>
          </p>
          <div className="mt-3"><UploadForm action={uploadCostCodeMap} /></div>
        </div>
        <form action={addCostCodeLink} className="card space-y-2 p-4">
          <h3 className="font-semibold">Add one link</h3>
          <input name="costCode" className="input" placeholder="Cost code" required />
          <input name="csiCode" className="input" placeholder="CSI code or prefix" required />
          <button className="btn-primary">Add</button>
        </form>
        <p className="text-xs text-slate-500">This map is company-wide. Each project then names the purchasing agent for each cost code.</p>
      </aside>
    </div>
  );
}
