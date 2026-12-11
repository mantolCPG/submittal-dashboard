import ExcelJS from "exceljs";

export type Row = Record<string, string>;

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("result" in v && v.result != null) return cellText(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String(v.text);
    if ("hyperlink" in v) return String((v as { hyperlink: string }).hyperlink);
    return "";
  }
  return String(v).trim();
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Reads the first sheet (or the named one) of an .xlsx or .csv upload and maps columns to field keys.
 * `fields` maps each field key to the header spellings it accepts. The header row is the first row
 * within the top 15 that matches at least `minMatches` fields, so title rows above the table are skipped.
 */
export async function readTable(
  data: ArrayBuffer,
  fileName: string,
  fields: Record<string, string[]>,
  opts: { sheetNames?: string[]; minMatches?: number } = {},
): Promise<{ rows: Row[]; matched: string[] }> {
  const wb = new ExcelJS.Workbook();
  if (fileName.toLowerCase().endsWith(".csv")) {
    const { Readable } = await import("stream");
    await wb.csv.read(Readable.from(Buffer.from(data)));
  } else {
    await wb.xlsx.load(data);
  }
  const want = opts.sheetNames?.map(norm) ?? [];
  const sheets = wb.worksheets;
  const ordered = [
    ...sheets.filter((s) => want.includes(norm(s.name))),
    ...sheets.filter((s) => !want.includes(norm(s.name))),
  ];
  const minMatches = opts.minMatches ?? 2;

  for (const ws of ordered) {
    for (let h = 1; h <= Math.min(15, ws.rowCount); h++) {
      const header = ws.getRow(h);
      const colFor: Record<string, number> = {};
      header.eachCell((cell, col) => {
        const t = norm(cellText(cell.value));
        for (const [key, aliases] of Object.entries(fields)) {
          if (colFor[key] == null && aliases.some((a) => norm(a) === t)) colFor[key] = col;
        }
      });
      if (Object.keys(colFor).length < minMatches) continue;
      const rows: Row[] = [];
      for (let r = h + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const out: Row = {};
        let any = false;
        for (const [key, col] of Object.entries(colFor)) {
          out[key] = cellText(row.getCell(col).value);
          if (out[key]) any = true;
        }
        if (any) rows.push(out);
      }
      return { rows, matched: Object.keys(colFor) };
    }
  }
  return { rows: [], matched: [] };
}

export async function workbookResponse(wb: ExcelJS.Workbook, fileName: string) {
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName.replace(/"/g, "")}"`,
    },
  });
}

export function parseDate(s: string | undefined): Date | null {
  if (!s) return null;
  const n = Number(s);
  if (!Number.isNaN(n) && n > 20000 && n < 80000) return new Date(Math.round((n - 25569) * 86400000)); // Excel serial
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
