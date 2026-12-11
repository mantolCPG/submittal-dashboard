import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { Selector } from "./Selector";

export default async function SelectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireProject(id, "ADMIN");
  const [sections, types, existing] = await Promise.all([
    prisma.csiSection.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.submittalType.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.requiredSubmittal.findMany({ where: { projectId: id }, select: { specSection: true, type: true } }),
  ]);
  return (
    <Selector
      projectId={id}
      sections={sections.map(({ code, division, title, scope }) => ({ code, division, title, scope }))}
      types={types.map((t) => ({ name: t.name, formaName: t.formaName, defaultOn: t.defaultOn }))}
      existing={existing.map((e) => `${e.specSection}|${e.type}`)}
    />
  );
}
