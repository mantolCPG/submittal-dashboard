import { prisma } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { setUserRole, addUser, uploadUsers } from "@/app/actions/admin";
import { UploadForm } from "@/components/UploadForm";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { ROLES, roleLabel } from "@/lib/roles";

export default async function UsersAdmin() {
  const me = await currentUser();
  const users = await prisma.user.findMany({ orderBy: [{ role: "asc" }, { email: "asc" }], include: { _count: { select: { memberships: true } } } });
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        {ROLES.map((r) => (
          <div key={r.key} className="card p-4">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-white">{r.label}</div>
              <span className="text-[12px] tabular-nums text-slate-500">{users.filter((u) => u.role === r.key).length}</span>
            </div>
            <p className="mt-1 text-[13px] text-slate-500">{r.blurb}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="card overflow-hidden">
          <table className="table">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Projects</th><th>Last sign-in</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.name ?? ([u.firstName, u.lastName].filter(Boolean).join(" ") || "-")}</td>
                  <td>{u.email}</td>
                  <td>
                    {u.id === me?.id ? `${roleLabel(u.role)} (you)` : (
                      <AutoSubmitSelect action={setUserRole.bind(null, u.id)} name="role" defaultValue={u.role} options={ROLES.map((r) => ({ value: r.key, label: r.label }))} />
                    )}
                  </td>
                  <td className="tabular-nums">{u._count.memberships}</td>
                  <td className="text-slate-500">{u.lastSignInAt ? u.lastSignInAt.toLocaleDateString() : "Not yet"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-6">
          <div className="card space-y-3 p-4">
            <h3 className="font-semibold">Bulk upload</h3>
            <p className="text-sm text-slate-500">Download the template (it includes everyone already here), add or edit rows, then upload it. Existing users are updated by email; nobody is deleted.</p>
            <a className="btn inline-block" href="/api/users-template">Download template</a>
            <UploadForm action={uploadUsers} modes={false} button="Upload users" />
          </div>
          <form action={addUser} className="card space-y-3 p-4">
            <h3 className="font-semibold">Add one user</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input name="firstName" className="input" placeholder="First name" />
              <input name="lastName" className="input" placeholder="Last name" />
            </div>
            <input name="email" type="email" className="input" placeholder="name@centerparkgroup.com" required />
            <select name="role" defaultValue="MEMBER" className="input">
              {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
            <button className="btn-primary">Add user</button>
          </form>
        </div>
      </div>
    </div>
  );
}
