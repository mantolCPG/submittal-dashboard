import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { inviteMember, removeMember, setMemberRole } from "@/app/actions/projects";
import { ConfirmButton } from "@/components/ConfirmButton";

export default async function Members({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { isAdmin, user } = await requireProject(id);
  const members = await prisma.projectMember.findMany({ where: { projectId: id }, include: { user: true }, orderBy: { createdAt: "asc" } });
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="card overflow-hidden">
        <table className="table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Signed in</th><th></th></tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td>{m.user.name ?? "—"}</td>
                <td>{m.user.email}</td>
                <td>
                  {isAdmin && m.userId !== user.id ? (
                    <form action={setMemberRole.bind(null, id, m.id, m.role === "ADMIN" ? "MEMBER" : "ADMIN")}>
                      <span className="mr-2">{m.role === "ADMIN" ? "Project admin" : "Member"}</span>
                      <button className="text-xs text-brand-700 underline">{m.role === "ADMIN" ? "Make member" : "Make admin"}</button>
                    </form>
                  ) : m.role === "ADMIN" ? "Project admin" : "Member"}
                </td>
                <td className="text-slate-500">{m.user.lastSignInAt ? m.user.lastSignInAt.toLocaleDateString() : "Not yet"}</td>
                <td className="text-right">
                  {isAdmin && m.userId !== user.id && (
                    <form action={removeMember.bind(null, id, m.id)}><ConfirmButton label="Remove" /></form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isAdmin && (
        <aside className="card h-fit p-4">
          <h3 className="font-semibold">Invite members</h3>
          <p className="mt-1 text-sm text-slate-600">Enter work emails. They get access the first time they sign in with Microsoft 365.</p>
          <form action={inviteMember.bind(null, id)} className="mt-3 space-y-3">
            <textarea name="emails" rows={3} className="input" placeholder="name@company.com, other@company.com" required />
            <select name="role" className="input">
              <option value="DEFAULT">Role from their company role</option>
              <option value="MEMBER">Member</option>
              <option value="ADMIN">Project admin</option>
            </select>
            <button className="btn-primary">Invite</button>
          </form>
        </aside>
      )}
    </div>
  );
}
