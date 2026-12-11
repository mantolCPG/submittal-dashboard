"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Segmented control, like macOS / iOS. */
export function Tabs({ base, tabs }: { base: string; tabs: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-full p-1" style={{ background: "rgb(255 255 255 / 0.05)", boxShadow: "inset 0 0 0 0.5px rgb(255 255 255 / 0.08)" }}>
      {tabs.map((t) => {
        const href = base + t.href;
        const active = t.href === "" ? path === base || path.startsWith(base + "/submittals") || path.startsWith(base + "/select") : path.startsWith(href);
        return (
          <Link
            key={t.href}
            href={href}
            className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition ${
              active ? "bg-white/12 text-white shadow-[0_1px_2px_rgb(0_0_0/0.4),inset_0_0_0_0.5px_rgb(255_255_255/0.15)]" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
