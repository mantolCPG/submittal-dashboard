import { prisma } from "@/lib/db";
import { savePurchaser } from "@/app/actions/costcodes";

export default async function Purchasers() {
  const [people, counts] = await Promise.all([
    prisma.purchaser.findMany({ orderBy: { name: "asc" } }),
    prisma.costCode.groupBy({ by: ["purchaserName"], where: { active: true }, _count: true }),
  ]);
  const n = new Map(counts.map((c) => [c.purchaserName, c._count]));
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Name</th><th>Title / role</th><th>Email (Forma Manager)</th><th>Active codes</th><th></th></tr></thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td colSpan={3}>
                  <form action={savePurchaser} id={`p-${p.id}`} className="grid grid-cols-3 gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <input name="name" defaultValue={p.name} className="input py-1" />
                    <input name="title" defaultValue={p.title} className="input py-1" placeholder="Title" />
                    <input name="email" type="email" defaultValue={p.email} className={`input py-1 ${p.email ? "" : "ring-1 ring-amber-700"}`} placeholder="Needed for Forma" />
                  </form>
                </td>
                <td className="tabular-nums">{n.get(p.name) ?? 0}</td>
                <td><button form={`p-${p.id}`} className="btn py-1 text-xs">Save</button></td>
              </tr>
            ))}
            {people.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-slate-500">No purchasers yet. Uploading the cost code master adds them.</td></tr>}
          </tbody>
        </table>
      </div>
      <aside className="space-y-4">
        <form action={savePurchaser} className="card space-y-2 p-4">
          <h3 className="font-semibold">Add a purchaser</h3>
          <input name="name" className="input" placeholder="Full name" required />
          <input name="title" className="input" placeholder="Title or role" />
          <input name="email" type="email" className="input" placeholder="Email (blank = first initial + last name)" />
          <button className="btn-primary">Add</button>
        </form>
        <p className="text-xs text-slate-500">
          Team entries such as &quot;Finance - DM&quot; have no automatic email. Give them a person&apos;s or a shared mailbox&apos;s email, or reassign their cost codes.
          Forma only accepts a Manager who is a member of the Forma project.
        </p>
      </aside>
    </div>
  );
}
