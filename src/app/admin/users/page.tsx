import { prisma } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { setCompanyAdmin, addUser } from "@/app/actions/admin";

export default async function UsersAdmin() {
  const me = await currentUser();
  const users = await prisma.user.findMany({ orderBy: { email: "asc" }, include: { _count: { select: { memberships: true } } } });
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="card overflow-hidden">
        <table className="table">
          <thead><tr><th>Email</th><th>Name</th><th>Projects</th><th>Company admin</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.email}</td>
                <td>{u.name}</td>
                <td>{u._count.memberships}</td>
                <td>
                  {u.id === me?.id ? "Yes (you)" : (
                    <form action={setCompanyAdmin.bind(null, u.id, !u.isCompanyAdmin)}>
                      <span className="mr-2">{u.isCompanyAdmin ? "Yes" : "No"}</span>
                      <button className="text-xs text-brand-700 underline">{u.isCompanyAdmin ? "Remove" : "Make admin"}</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form action={addUser} className="card h-fit space-y-3 p-4">
        <h3 className="font-semibold">Add a user</h3>
        <input name="email" type="email" className="input" placeholder="name@company.com" required />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="admin" /> Company admin</label>
        <button className="btn-primary">Add</button>
      </form>
    </div>
  );
}
