import { requireProject } from "@/lib/session";
import { Tabs } from "@/components/Tabs";

export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project, isAdmin } = await requireProject(id);
  const tabs = [
    { href: "", label: "Required submittals" },
    { href: "/library", label: "Package library" },
    { href: "/members", label: "Members" },
    ...(isAdmin ? [{ href: "/cost-codes", label: "Purchaser overrides" }, { href: "/settings", label: "Settings" }] : []),
  ];
  return (
    <div>
      <div className="mb-6">
        <div className="text-[13px] font-medium text-slate-500">{[project.number, project.market].filter(Boolean).join("  ·  ") || "Project"}</div>
        <h1 className="mt-0.5 text-3xl font-semibold text-white">{project.name}</h1>
      </div>
      <Tabs base={`/projects/${id}`} tabs={tabs} />
      <div className="pt-6">{children}</div>
    </div>
  );
}
