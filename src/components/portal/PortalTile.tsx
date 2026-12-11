import Link from "next/link";
import { ICONS, type Portal } from "@/lib/portals";

function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {(ICONS[name] ?? []).map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

/** A live portal/tool tile, or a dimmed "Coming soon" one when it has no link yet. */
export function PortalTile({ p, children }: { p: Portal; children?: React.ReactNode }) {
  const body = (
    <>
      <div className="flex items-start justify-between">
        <span className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: p.href ? p.color : "rgb(255 255 255 / 0.08)" }}>
          <Icon name={p.icon} />
        </span>
        {!p.href && <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">Coming soon</span>}
      </div>
      <div className={`mt-4 text-lg font-semibold ${p.href ? "text-white" : "text-slate-500"}`}>{p.title}</div>
      <p className="mt-1 text-[13px] text-slate-500">{p.blurb}</p>
      {children}
    </>
  );
  return p.href ? (
    <Link href={p.href} className="card group block p-5 transition hover:-translate-y-0.5 hover:shadow-[inset_0_0_0_0.5px_rgb(255_255_255/0.2),0_30px_60px_-30px_rgb(10_132_255/0.35)]">{body}</Link>
  ) : (
    <div className="card p-5 opacity-70">{body}</div>
  );
}
