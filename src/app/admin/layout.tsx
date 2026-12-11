import { requireCompanyAdmin } from "@/lib/session";
import { Tabs } from "@/components/Tabs";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireCompanyAdmin();
  return (
    <div>
      <h1 className="mb-6 text-3xl font-semibold text-white">Company settings</h1>
      <Tabs
        base="/admin"
        tabs={[
          { href: "/csi", label: "CSI list" },
          { href: "/types", label: "Submittal types" },
          { href: "/cost-codes", label: "Cost codes" },
          { href: "/purchasers", label: "Purchasers" },
          { href: "/covers", label: "Cover pages" },
          { href: "/users", label: "Users" },
        ]}
      />
      <div className="pt-6">{children}</div>
    </div>
  );
}
