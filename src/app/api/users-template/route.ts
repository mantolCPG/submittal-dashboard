import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { requireCompanyAdmin } from "@/lib/session";
import { workbookResponse } from "@/lib/sheets";
import { ROLES, roleLabel } from "@/lib/roles";

/** Users bulk-upload template, pre-filled with the current users so it doubles as an export. */
export async function GET() {
  await requireCompanyAdmin();
  const [users, projects] = await Promise.all([
    prisma.user.findMany({ orderBy: [{ lastName: "asc" }, { email: "asc" }], include: { memberships: { include: { project: { select: { number: true, name: true } } } } } }),
    prisma.project.findMany({ orderBy: { name: "asc" }, select: { number: true, name: true, market: true } }),
  ]);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Users", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "First Name", key: "first", width: 16 },
    { header: "Last Name", key: "last", width: 18 },
    { header: "Email", key: "email", width: 34 },
    { header: "Role", key: "role", width: 18 },
    { header: "Projects", key: "projects", width: 40 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0057B3" } };
  for (const u of users) {
    const [f, ...rest] = (u.name ?? "").split(" ");
    ws.addRow({
      first: u.firstName || f || "",
      last: u.lastName || rest.join(" "),
      email: u.email,
      role: roleLabel(u.role),
      projects: u.memberships.map((m) => m.project.number || m.project.name).join(", "),
    });
  }
  if (!users.length) ws.addRow({ first: "Chip", last: "Becude", email: "cbecude@centerparkgroup.com", role: "Project Member", projects: "" });
  const roleList = `"${ROLES.map((r) => r.label).join(",")}"`;
  for (let r = 2; r <= 500; r++) ws.getCell(`D${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [roleList], showErrorMessage: true, errorTitle: "Role", error: "Pick Company Admin, Project Admin or Project Member." };

  const help = wb.addWorksheet("Roles");
  help.columns = [{ header: "Role", width: 18 }, { header: "What they can do", width: 100 }];
  help.getRow(1).font = { bold: true };
  for (const r of ROLES) help.addRow([r.label, r.blurb]);
  help.addRow([]);
  help.addRow(["Projects column", "Optional. Project numbers (or names) separated by commas. The person is added to each one: admins as project admin, members as member."]);
  help.addRow(["Blank role", "Treated as Project Member."]);

  const pj = wb.addWorksheet("Projects");
  pj.columns = [{ header: "Project Number", width: 18 }, { header: "Project Name", width: 40 }, { header: "Market", width: 16 }];
  pj.getRow(1).font = { bold: true };
  for (const p of projects) pj.addRow([p.number, p.name, p.market]);
  return workbookResponse(wb, "Users template.xlsx");
}
