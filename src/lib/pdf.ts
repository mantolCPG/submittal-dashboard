import { PDFDocument, PDFPage, StandardFonts, rgb, degrees, PDFFont, PDFName, PDFArray, PDFRawStream, PDFRef } from "pdf-lib";
import { execFile } from "child_process";
import { promisify } from "util";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";

const run = promisify(execFile);

export const sha256 = (data: Uint8Array | string) => crypto.createHash("sha256").update(data).digest("hex");

const OFFICE_EXT = new Set([".doc", ".docx", ".xls", ".xlsx", ".xlsm", ".ppt", ".pptx", ".rtf", ".odt", ".ods", ".txt", ".csv"]);
const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg"]);

/** Converts one vendor file to PDF bytes. PDFs pass through; images get a letter page; Office files go through LibreOffice. */
export async function toPdf(fileName: string, data: Uint8Array): Promise<Uint8Array> {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === ".pdf") return data;
  if (IMAGE_EXT.has(ext)) {
    const doc = await PDFDocument.create();
    const img = ext === ".png" ? await doc.embedPng(data) : await doc.embedJpg(data);
    const landscape = img.width > img.height;
    const [W, H] = landscape ? [792, 612] : [612, 792];
    const scale = Math.min((W - 36) / img.width, (H - 36) / img.height, 1);
    const page = doc.addPage([W, H]);
    page.drawImage(img, { x: (W - img.width * scale) / 2, y: (H - img.height * scale) / 2, width: img.width * scale, height: img.height * scale });
    return doc.save();
  }
  if (OFFICE_EXT.has(ext)) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "conv-"));
    try {
      const src = path.join(dir, `in${ext}`);
      await fs.writeFile(src, data);
      await run(process.env.SOFFICE_PATH ?? "soffice", ["--headless", "--norestore", `-env:UserInstallation=file://${dir}/profile`, "--convert-to", "pdf", "--outdir", dir, src], {
        timeout: 120_000,
      });
      return new Uint8Array(await fs.readFile(path.join(dir, "in.pdf")));
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
  throw new Error(`${fileName}: file type ${ext || "(none)"} is not supported. Use PDF, Word, Excel, PowerPoint, PNG or JPG.`);
}

/** Text of every page, in order, using pdf.js. */
export async function extractPageTexts(data: Uint8Array): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(data), useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    out.push(tc.items.map((it) => ("str" in it ? it.str : "")).join(" ").replace(/\s+/g, " ").trim());
    page.cleanup();
  }
  await task.destroy();
  return out;
}

/** Hash of a page's raw drawing instructions; used to compare pages that have no text (scans). */
export function pageContentHash(page: PDFPage): string {
  const h = crypto.createHash("sha256");
  const contents = page.node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
  for (const s of streams) {
    const obj = s instanceof PDFRef ? page.doc.context.lookup(s) : s;
    if (obj instanceof PDFRawStream) h.update(obj.contents);
  }
  // Images are drawn by reference, so hash the image streams too.
  const xobjs = page.node.Resources()?.lookup(PDFName.of("XObject"));
  if (xobjs && "entries" in xobjs) {
    for (const [, ref] of (xobjs as unknown as { entries(): [PDFName, PDFRef][] }).entries()) {
      const x = page.doc.context.lookup(ref);
      if (x instanceof PDFRawStream) h.update(x.contents);
    }
  }
  return h.digest("hex");
}

export type CoverData = {
  companyName: string;
  projectName: string;
  projectNumber: string;
  submittalNumber: string;
  revision: number;
  specSection: string;
  specSectionName: string;
  title: string;
  type: string;
  vendor: string;
  manager: string;
  preparedBy: string;
  date: string;
  pageCount: number;
  contents: { name: string; pages: string }[];
  changeSummary: string;
  remarks: string;
};

/** Keys an admin can map a cover template's form fields to. */
export const COVER_FIELDS: { key: keyof CoverData; label: string }[] = [
  { key: "companyName", label: "Company name" },
  { key: "projectName", label: "Project name" },
  { key: "projectNumber", label: "Project number" },
  { key: "submittalNumber", label: "Submittal number" },
  { key: "revision", label: "Revision number" },
  { key: "specSection", label: "Spec section #" },
  { key: "specSectionName", label: "Spec section name" },
  { key: "title", label: "Submittal title" },
  { key: "type", label: "Submittal type" },
  { key: "vendor", label: "Vendor / subcontractor" },
  { key: "manager", label: "Manager (purchasing agent)" },
  { key: "preparedBy", label: "Prepared by" },
  { key: "date", label: "Date" },
  { key: "pageCount", label: "Page count" },
  { key: "contents", label: "Contents list" },
  { key: "changeSummary", label: "Revision summary" },
  { key: "remarks", label: "Remarks" },
];

function coverValue(d: CoverData, key: keyof CoverData): string {
  if (key === "contents") return d.contents.map((c) => `${c.name} (pp. ${c.pages})`).join("\n");
  if (key === "revision") return String(d.revision);
  return String(d[key] ?? "");
}

/** Guess a mapping from form field names to cover keys, e.g. "Project Name" -> projectName. */
export function guessFieldMap(fieldNames: string[]): Record<string, keyof CoverData> {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const aliases: Record<string, (keyof CoverData)[]> = {};
  for (const f of COVER_FIELDS) aliases[norm(f.label)] = [f.key];
  Object.assign(aliases, {
    project: ["projectName"], projectno: ["projectNumber"], jobnumber: ["projectNumber"], jobno: ["projectNumber"], submittalno: ["submittalNumber"],
    submittal: ["submittalNumber"], rev: ["revision"], revision: ["revision"], specsection: ["specSection"], section: ["specSection"],
    description: ["title"], subject: ["title"], vendor: ["vendor"], subcontractor: ["vendor"], supplier: ["vendor"], contractor: ["vendor"],
    manager: ["manager"], purchasingagent: ["manager"], preparedby: ["preparedBy"], submittedby: ["preparedBy"], date: ["date"],
    pages: ["pageCount"], summary: ["changeSummary"], revisionsummary: ["changeSummary"], changes: ["changeSummary"], remarks: ["remarks"], notes: ["remarks"], comments: ["remarks"],
  });
  const out: Record<string, keyof CoverData> = {};
  for (const name of fieldNames) {
    const hit = aliases[norm(name)];
    if (hit) out[name] = hit[0];
  }
  return out;
}

export async function templateFieldNames(template: Uint8Array) {
  const doc = await PDFDocument.load(template, { ignoreEncryption: true });
  return doc.getForm().getFields().map((f) => f.getName());
}

/** Fills an admin-uploaded fillable PDF cover. Fields not in the map are left blank. */
async function fillTemplate(template: Uint8Array, fieldMap: Record<string, string>, d: CoverData) {
  const doc = await PDFDocument.load(template, { ignoreEncryption: true });
  const form = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const [fieldName, key] of Object.entries(fieldMap)) {
    try {
      const field = form.getTextField(fieldName);
      if (key === "changeSummary" || key === "contents" || key === "remarks") field.enableMultiline();
      field.setText(coverValue(d, key as keyof CoverData));
    } catch {
      // Not a text field (checkbox, signature) or missing: skip.
    }
  }
  form.updateFieldAppearances(font);
  form.flatten();
  return doc;
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const t = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(t, size) > width && line) {
        lines.push(line);
        line = word;
      } else line = t;
    }
    lines.push(line);
  }
  return lines;
}

// Standard fonts only encode WinAnsi; strip anything else so a stray symbol cannot break the cover.
const safe = (s: string) => s.replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");

/** Built-in cover page used when the project has no uploaded template. */
async function drawDefaultCover(d: CoverData) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.06, 0.17, 0.31);
  const grey = rgb(0.4, 0.45, 0.5);
  const M = 48;
  let y = 744;

  page.drawRectangle({ x: 0, y: 742, width: 612, height: 50, color: navy });
  page.drawText(safe(d.companyName || "SUBMITTAL"), { x: M, y: 762, size: 14, font: bold, color: rgb(1, 1, 1) });
  page.drawText("SUBMITTAL TRANSMITTAL", { x: 612 - M - bold.widthOfTextAtSize("SUBMITTAL TRANSMITTAL", 12), y: 763, size: 12, font: bold, color: rgb(1, 1, 1) });
  y = 712;

  page.drawText(safe(`${d.submittalNumber}  -  Revision ${d.revision}`), { x: M, y, size: 18, font: bold, color: navy });
  y -= 20;
  for (const l of wrap(safe(d.title), reg, 12, 612 - 2 * M)) {
    page.drawText(l, { x: M, y, size: 12, font: reg });
    y -= 15;
  }
  y -= 8;

  const rows: [string, string][] = [
    ["Project", `${d.projectName}${d.projectNumber ? ` (${d.projectNumber})` : ""}`],
    ["Spec section", `${d.specSection} ${d.specSectionName}`.trim()],
    ["Submittal type", d.type],
    ["Vendor / subcontractor", d.vendor],
    ["Manager", d.manager],
    ["Prepared by", d.preparedBy],
    ["Date", d.date],
    ["Pages", `${d.pageCount} (plus this cover)`],
  ];
  for (const [k, v] of rows) {
    page.drawLine({ start: { x: M, y: y + 12 }, end: { x: 612 - M, y: y + 12 }, thickness: 0.5, color: rgb(0.85, 0.87, 0.9) });
    page.drawText(k.toUpperCase(), { x: M, y, size: 8, font: bold, color: grey });
    page.drawText(safe(v || "-"), { x: M + 150, y, size: 10, font: reg });
    y -= 20;
  }

  const box = (label: string, text: string, minH: number, color = navy) => {
    y -= 10;
    page.drawText(label, { x: M, y, size: 9, font: bold, color });
    y -= 6;
    const lines = wrap(safe(text || "-"), reg, 9.5, 612 - 2 * M - 16).slice(0, 18);
    const h = Math.max(minH, lines.length * 12 + 14);
    page.drawRectangle({ x: M, y: y - h, width: 612 - 2 * M, height: h, borderColor: rgb(0.8, 0.82, 0.86), borderWidth: 0.75 });
    let ly = y - 14;
    for (const l of lines) {
      page.drawText(l, { x: M + 8, y: ly, size: 9.5, font: reg });
      ly -= 12;
    }
    y -= h + 6;
  };

  box(d.revision > 0 ? `REVISION ${d.revision} SUMMARY  (changed sheets are flagged in red)` : "SUMMARY", d.changeSummary || "Initial submittal.", 48, d.revision > 0 ? rgb(0.75, 0.1, 0.1) : navy);
  box("CONTENTS", d.contents.map((c) => `${c.name}  -  pages ${c.pages}`).join("\n"), 40);
  box("REMARKS", d.remarks, 36);

  // Blank review stamp area for the design team.
  const sy = Math.max(y - 110, 40);
  page.drawRectangle({ x: 612 - M - 220, y: sy, width: 220, height: 100, borderColor: rgb(0.8, 0.82, 0.86), borderWidth: 0.75 });
  page.drawText("REVIEWER STAMP", { x: 612 - M - 212, y: sy + 88, size: 7, font: bold, color: grey });
  return doc;
}

export async function buildCover(d: CoverData, template?: { pdf: Uint8Array; fieldMap: Record<string, string> }) {
  if (template && Object.keys(template.fieldMap).length) return fillTemplate(template.pdf, template.fieldMap, d);
  return drawDefaultCover(d);
}

/** Draws a red flag with "REV n" in the visual top-right corner of a page, allowing for page rotation. */
export function drawRevisionFlag(page: PDFPage, font: PDFFont, revision: number) {
  const { width: w, height: h } = page.getSize();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  const pad = 14;
  // Visual top-right corner in unrotated page coordinates, and the text angle that reads upright.
  const corner: Record<number, [number, number]> = { 0: [w - pad, h - pad], 90: [pad, h - pad], 180: [pad, pad], 270: [w - pad, pad] };
  const [cx, cy] = corner[rot] ?? corner[0];
  const ang = rot;
  const rad = (ang * Math.PI) / 180;
  // Rotate a local offset (dx right, dy up as the reader sees it) into page coordinates.
  const at = (dx: number, dy: number) => ({ x: cx + dx * Math.cos(rad) - dy * Math.sin(rad), y: cy + dx * Math.sin(rad) + dy * Math.cos(rad) });
  const red = rgb(0.86, 0.1, 0.1);
  const label = `REV ${revision}`;
  const tw = font.widthOfTextAtSize(label, 9);
  const boxW = tw + 34;
  const o = at(-boxW, -24);
  page.drawRectangle({ x: o.x, y: o.y, width: boxW, height: 24, rotate: degrees(ang), color: rgb(1, 1, 1), borderColor: red, borderWidth: 1.5, opacity: 0.95 });
  // Flag: pole plus triangle.
  const p0 = at(-boxW + 8, -20), p1 = at(-boxW + 8, -4);
  page.drawLine({ start: p0, end: p1, thickness: 1.5, color: red });
  const t1 = at(-boxW + 8, -4), t2 = at(-boxW + 20, -8), t3 = at(-boxW + 8, -12);
  page.drawSvgPath(`M ${t1.x} ${-t1.y} L ${t2.x} ${-t2.y} L ${t3.x} ${-t3.y} Z`, { x: 0, y: 0, color: red });
  const tp = at(-boxW + 24, -16);
  page.drawText(label, { x: tp.x, y: tp.y, size: 9, font, color: red, rotate: degrees(ang) });
}

/** Small footer stamp on every body page: submittal number, revision, page x of n. */
export function drawFooter(page: PDFPage, font: PDFFont, text: string) {
  const { width: w, height: h } = page.getSize();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  const size = 7;
  const tw = font.widthOfTextAtSize(text, size);
  // Bottom-centre as the reader sees it.
  const pos: Record<number, { x: number; y: number }> = {
    0: { x: w / 2 - tw / 2, y: 8 },
    90: { x: w - 8, y: h / 2 - tw / 2 },
    180: { x: w / 2 + tw / 2, y: h - 8 },
    270: { x: 8, y: h / 2 + tw / 2 },
  };
  page.drawText(text, { ...(pos[rot] ?? pos[0]), size, font, color: rgb(0.35, 0.35, 0.35), rotate: degrees(rot) });
}

export { PDFDocument, StandardFonts };
