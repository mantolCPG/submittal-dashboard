"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ admin }: { admin: boolean }) {
  const path = usePathname();
  const links = [
    { href: "/", label: "Home", active: path === "/" },
    { href: "/purchasing", label: "Purchasing", active: ["/purchasing", "/submittals", "/projects", "/find"].some((p) => path.startsWith(p)) },
  ];
  if (admin) links.push({ href: "/admin/csi", label: "Company settings", active: path.startsWith("/admin") });
  return (
    <nav className="flex gap-1 rounded-full p-1" style={{ background: "rgb(255 255 255 / 0.05)" }}>
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={`rounded-full px-3.5 py-1 text-[13px] font-medium transition ${l.active ? "bg-white/12 text-white shadow-[inset_0_0_0_0.5px_rgb(255_255_255/0.15)]" : "text-slate-500 hover:text-slate-800"}`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
