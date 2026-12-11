import ExcelJS from "exceljs";
import { requireUser } from "@/lib/session";
import { FORMA_COLUMNS } from "@/lib/forma";
import { workbookResponse } from "@/lib/sheets";

// Blank upload templates so admins know which headings the app reads.
const SAMPLES: Record<string, { file: string; headers: string[]; example: (string | number)[] }> = {
  "required-submittals": {
    file: "Required submittals sample.xlsx",
    headers: FORMA_COLUMNS.map((c) => c.header),
    example: ["09 21 16", "Gypsum Board Assemblies", "", "Gypsum Board Assemblies - Product Data", "Party walls, ceilings", "Product Data", "Normal", "ABC Drywall", "", "", "", "", "", "", "", 14],
  },
  "purchasing-agents": {
    file: "Purchasing agent assignments sample.xlsx",
    headers: ["Cost Code", "Description", "Purchasing Agent", "Email"],
    example: ["09-200", "Drywall", "Jane Smith", "jsmith@company.com"],
  },
  "cost-code-csi": {
    file: "Cost code to CSI map sample.xlsx",
    headers: ["Cost Code", "CSI Code"],
    example: ["09-200", "09 21 16"],
  },
  csi: {
    file: "CSI list sample.xlsx",
    headers: ["CSI Division / Category", "Spec Section", "Section Title", "Scope Description"],
    example: ["09 Finishes", "09 21 16", "Gypsum Board Assemblies", "Party walls, ceilings"],
  },
};

export async function GET(_req: Request, { params }: { params: Promise<{ kind: string }> }) {
  await requireUser();
  const { kind } = await params;
  const s = SAMPLES[kind];
  if (!s) return new Response("Not found", { status: 404 });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  ws.addRow(s.headers).font = { bold: true };
  ws.addRow(s.example);
  ws.columns.forEach((c) => (c.width = 22));
  return workbookResponse(wb, s.file);
}
