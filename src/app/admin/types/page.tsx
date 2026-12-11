import { prisma } from "@/lib/db";
import { saveType, deleteType } from "@/app/actions/admin";
import { ConfirmButton } from "@/components/ConfirmButton";

export default async function TypesAdmin() {
  const types = await prisma.submittalType.findMany({ orderBy: { sortOrder: "asc" } });
  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-slate-600">
        Forma only imports types that already exist in the Forma project (Submittals &gt; Settings &gt; Types). Set the Forma name to match exactly.
      </p>
      <div className="card overflow-hidden">
        <table className="table">
          <thead><tr><th>Name in app</th><th>Forma type name</th><th>Ticked by default</th><th></th></tr></thead>
          <tbody>
            {types.map((t) => (
              <tr key={t.id}>
                <td colSpan={3}>
                  <form action={saveType} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={t.id} />
                    <input name="name" defaultValue={t.name} className="input" />
                    <input name="formaName" defaultValue={t.formaName} className="input" />
                    <label className="flex items-center gap-1 whitespace-nowrap text-sm"><input type="checkbox" name="defaultOn" defaultChecked={t.defaultOn} /> Default</label>
                    <button className="btn">Save</button>
                  </form>
                </td>
                <td><form action={deleteType.bind(null, t.id)}><ConfirmButton label="Delete" /></form></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form action={saveType} className="card flex items-center gap-2 p-3">
        <input name="name" className="input" placeholder="New type name" required />
        <input name="formaName" className="input" placeholder="Forma type name (if different)" />
        <button className="btn-primary whitespace-nowrap">Add type</button>
      </form>
    </div>
  );
}
