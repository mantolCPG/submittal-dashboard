import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { submittalNumber } from "@/lib/packages";
import { BuildForm } from "./BuildForm";

export default async function BuildPage({ params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  await requireProject(id);
  const s = await prisma.requiredSubmittal.findUnique({
    where: { id: sid, projectId: id },
    include: { packages: { orderBy: { revision: "desc" }, include: { createdBy: true } } },
  });
  if (!s) notFound();
  const num = await submittalNumber(s);
  const latest = s.packages[0];
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="card p-5">
        <div className="text-xs uppercase tracking-wide text-slate-500">{num} · {s.type}</div>
        <h2 className="text-lg font-semibold">{s.title}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {latest
            ? `This will be Revision ${latest.revision + 1}. Pages are compared with Rev ${latest.revision}; changed sheets get a red flag and the cover gets a summary of the changes.`
            : "This will be Revision 0, the first submission."}
        </p>
        <BuildForm projectId={id} submittalId={sid} defaultVendor={latest?.vendor || s.responsibleContractor} />
      </div>
      <aside className="card h-fit p-4">
        <h3 className="font-semibold">Revisions</h3>
        <ul className="mt-2 space-y-2 text-sm">
          {s.packages.map((p) => (
            <li key={p.id} className="flex items-center justify-between">
              <Link className="text-brand-700 hover:underline" href={`/projects/${id}/library/${p.id}`}>Rev {p.revision}</Link>
              <span className="text-xs text-slate-500">{p.createdAt.toLocaleDateString()} · {p.createdBy.name ?? p.createdBy.email}</span>
            </li>
          ))}
          {!s.packages.length && <li className="text-slate-500">None yet.</li>}
        </ul>
      </aside>
    </div>
  );
}
