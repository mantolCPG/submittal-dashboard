import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ScanButton } from "@/components/ScanButton";
import { PORTALS } from "@/lib/portals";
import { PortalTile } from "@/components/portal/PortalTile";
import { APP_NAME } from "@/lib/brand";

/** Company hub: one tile per portal, with quick actions and a few live numbers. */
export default async function Home() {
  const user = await requireUser();
  const access = user.isCompanyAdmin ? {} : { members: { some: { userId: user.id } } };
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [projects, packagesThisMonth, recent] = await Promise.all([
    prisma.project.count({ where: access }),
    prisma.package.count({ where: { createdAt: { gte: monthStart }, submittal: { project: access } } }),
    prisma.package.findMany({
      where: { submittal: { project: access } },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { submittal: { include: { project: { select: { name: true } } } } },
    }),
  ]);
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/New_York" }));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = user.firstName || (user.name ?? "").split(" ")[0] || "";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-white">{greet}{first ? `, ${first}` : ""}</h1>
          <p className="mt-1 text-sm text-slate-500">Welcome to {APP_NAME}, Center Park&apos;s company hub.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <form action="/find"><input name="q" className="input w-64" placeholder="Find a package by ID..." /></form>
          <ScanButton />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PORTALS.map((p) => (
          <PortalTile key={p.key} p={p}>
            {p.key === "purchasing" && (
              <div className="mt-4 flex gap-5 text-[12px] text-slate-500">
                <span><span className="text-lg font-semibold tabular-nums text-white">{projects}</span> projects</span>
                <span><span className="text-lg font-semibold tabular-nums text-white">{packagesThisMonth}</span> packages this month</span>
              </div>
            )}
          </PortalTile>
        ))}
      </div>

      {recent.length > 0 && (
        <div className="card overflow-hidden">
          <div className="border-b border-white/8 px-5 py-3 text-sm font-semibold text-white">Recent packages</div>
          <ul>
            {recent.map((r) => (
              <li key={r.id} className="border-b border-white/5 last:border-0">
                <Link href={`/projects/${r.submittal.projectId}/library/${r.id}`} className="flex items-center justify-between gap-4 px-5 py-3 text-sm hover:bg-white/[0.03]">
                  <span className="truncate text-slate-800">{r.submittal.specSection} · {r.submittal.title} <span className="text-slate-500">· Rev {r.revision}</span></span>
                  <span className="shrink-0 text-[12px] text-slate-500">{r.submittal.project.name} · {r.createdAt.toLocaleDateString("en-US")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
