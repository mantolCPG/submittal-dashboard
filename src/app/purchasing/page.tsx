import Link from "next/link";
import { requireUser } from "@/lib/session";
import { PURCHASING_TOOLS } from "@/lib/portals";
import { PortalTile } from "@/components/portal/PortalTile";

export const metadata = { title: "Purchasing" };

export default async function Purchasing() {
  await requireUser();
  return (
    <div className="space-y-8">
      <div>
        <div className="text-[13px] text-slate-500"><Link href="/" className="hover:text-white">Home</Link> / Purchasing</div>
        <h1 className="mt-1 text-3xl font-semibold text-white">Purchasing</h1>
        <p className="mt-1 text-sm text-slate-500">Submittals, cost code assignments and purchasing tools.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PURCHASING_TOOLS.map((p) => <PortalTile key={p.key} p={p} />)}
      </div>
    </div>
  );
}
