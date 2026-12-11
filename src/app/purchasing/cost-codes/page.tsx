import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { CostCodeTable, type CostCodeRow } from "@/components/portal/CostCodeTable";

export const metadata = { title: "Cost Code Assignments" };

/** Read-only, searchable view of the company cost code master for everyone. */
export default async function CostCodeAssignments() {
  const user = await requireUser();
  const [codes, purchasers] = await Promise.all([
    prisma.costCode.findMany({ orderBy: { code: "asc" } }),
    prisma.purchaser.findMany(),
  ]);
  const email = new Map(purchasers.map((p) => [p.name, p.email]));
  const rows: CostCodeRow[] = codes.map((c) => ({
    code: c.code,
    description: c.description,
    division: c.division ? `${c.division}${c.divisionTitle ? ` - ${c.divisionTitle}` : ""}` : "",
    purchaser: c.purchaserName,
    email: email.get(c.purchaserName) ?? "",
    bundle: c.bundle,
    notes: c.notes,
    active: c.active,
  }));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-slate-500"><Link href="/" className="hover:text-white">Home</Link> / <Link href="/purchasing" className="hover:text-white">Purchasing</Link> / Cost codes</div>
          <h1 className="mt-1 text-3xl font-semibold text-white">Cost Code Assignments</h1>
          <p className="mt-1 text-sm text-slate-500">Center Park cost codes, CSI divisions and the purchaser assigned to each.</p>
        </div>
        {user.isCompanyAdmin && <Link href="/admin/cost-codes" className="btn">Edit or upload in Company settings</Link>}
      </div>
      <CostCodeTable rows={rows} />
    </div>
  );
}
