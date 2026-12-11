import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { requireProject } from "@/lib/session";
import { FORMA_COLUMNS, makeManagerResolver, effectiveManager } from "@/lib/forma";
import { workbookResponse } from "@/lib/sheets";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await requireProject(id, "ADMIN");
  const [subs, map, agents] = await Promise.all([
    prisma.requiredSubmittal.findMany({ where: { projectId: id }, orderBy: { sortOrder: "asc" } }),
    prisma.costCodeCsi.findMany(),
    prisma.costCodeAssignment.findMany({ where: { projectId: id } }),
  ]);
  const resolve = makeManagerResolver(map, agents);

  const wb = new ExcelJS.Workbook();
  // Sheet name matches the V3 generator's tab so the file is recognisable.
  const ws = wb.addWorksheet("Autodesk Template");
  ws.columns = FORMA_COLUMNS.map((c) => ({ header: c.header, key: c.key, width: Math.max(14, c.header.length + 2) }));
  ws.getRow(1).font = { bold: true };
  for (const s of subs) {
    ws.addRow({
      ...s,
      manager: effectiveManager(s, resolve).value,
      leadTimeDays: s.leadTimeDays ?? undefined,
    });
  }
  for (const key of ["submitterDueDate", "managerDueDate", "requiredDate", "requiredApprovalDate", "requiredOnJobSiteDate"]) {
    ws.getColumn(key).numFmt = "mm/dd/yyyy";
  }
  const name = `${project.number || project.name} Forma submittal import.xlsx`.replace(/[\\/:*?"<>|]/g, "-");
  return workbookResponse(wb, name);
}
