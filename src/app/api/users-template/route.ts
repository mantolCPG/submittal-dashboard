import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { requireCompanyAdmin } from "@/lib/session";
import { workbookResponse } from "@/lib/sheets";
import { ROLES, roleLabel } from "@/lib/roles";
import { projectHeader } from "@/lib/projects";

/** Users bulk-upload template, pre-filled with the current users so it doubles as an export. */
export async function GET() {
  await requireCompanyAdmin();
  const [users, projects] = await Promise.all([
    prisma.user.findMany({ orderBy: [{ lastName: "asc" }, { email: "asc" }], include: { memberships: { select: { projectId: true } } } }),
    prisma.project.findMany({ orderBy: [{ number: "asc" }, { name: "asc" }], select: { id: true, number: true, name: true, market: true } }),
  ]);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Users", { views: [{ state: "frozen", ySplit: 1, xSplit: 3 }] });
  // One Yes/No column per project, so nobody has to type project names.
  const projCols = projects.map((p) => ({ header: projectHeader(p), key: `p_${p.id}`, width: 16 }));
  ws.columns = [
    { header: "First Name", key: "first", width: 16 },
    { header: "Last Name", key: "last", width: 18 },
    { header: "Email", key: "email", width: 34 },
    { header: "Role", key: "role", width: 18 },
    ...projCols,
  ];
  const head = ws.getRow(1);
  head.height = 48;
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
  head.eachCell((c, col) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: col > 4 ? "FF3A3A3C" : "FF1C1C1E" } }));
  for (const u of users) {
    const [f, ...rest] = (u.name ?? "").split(" ");
    const member = new Set(u.memberships.map((m) => m.projectId));
    ws.addRow({
      first: u.firstName || f || "",
      last: u.lastName || rest.join(" "),
      email: u.email,
      role: roleLabel(u.role),
      ...Object.fromEntries(projects.map((p) => [`p_${p.id}`, member.has(p.id) ? "Yes" : "No"])),
    });
  }
  if (!users.length) ws.addRow({ first: "Chip", last: "Becude", email: "cbecude@centerparkgroup.com", role: "Project Member" });
  const roleList = `"${ROLES.map((r) => r.label).join(",")}"`;
  const lastCol = 4 + projects.length;
  for (let r = 2; r <= 500; r++) {
    ws.getCell(r, 4).dataValidation = { type: "list", allowBlank: true, formulae: [roleList], showErrorMessage: true, errorTitle: "Role", error: "Pick Company Admin, Project Admin or Project Member." };
    for (let c = 5; c <= lastCol; c++) {
      const cell = ws.getCell(r, c);
      cell.dataValidation = { type: "list", allowBlank: true, formulae: ['"Yes,No"'], showErrorMessage: true, errorTitle: "Project access", error: "Pick Yes or No." };
      cell.alignment = { horizontal: "center" };
    }
  }
  if (projects.length) {
    // Green for Yes makes the access grid easy to scan.
    ws.addConditionalFormatting({
      ref: `E2:${ws.getColumn(lastCol).letter}500`,
      rules: [{ type: "containsText", operator: "containsText", text: "Yes", priority: 1, style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: "FFD8F5DF" } }, font: { color: { argb: "FF0B6B2E" } } } }],
    });
  }

  const help = wb.addWorksheet("Roles");
  help.columns = [{ header: "Role", width: 18 }, { header: "What they can do", width: 100 }];
  help.getRow(1).font = { bold: true };
  for (const r of ROLES) help.addRow([r.label, r.blurb]);
  help.addRow([]);
  help.addRow(["Project columns", "One column per project. Yes adds the person to that project (admins as project admin, members as member). No removes them. Blank leaves it as is."]);
  help.addRow(["Blank role", "Treated as Project Member."]);

  const pj = wb.addWorksheet("Projects");
  pj.columns = [{ header: "Project Number", width: 18 }, { header: "Project Name", width: 40 }, { header: "Market", width: 16 }];
  pj.getRow(1).font = { bold: true };
  for (const p of projects) pj.addRow([p.number, p.name, p.market]);
  return workbookResponse(wb, "Users template.xlsx");
}
