import { PDFDocument, PDFPage, StandardFonts, rgb, degrees, pushGraphicsState, popGraphicsState, concatTransformationMatrix, PDFFont, PDFImage, PDFName, PDFArray, PDFHexString, PDFRawStream, PDFRef } from "pdf-lib";
import { execFile } from "child_process";
import { promisify } from "util";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import QRCode from "qrcode";
import fontkit from "@pdf-lib/fontkit";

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
  market: string;
  description: string;
  costCode: string;
  costCodeDescription: string;
  purchaserName: string;
  purchaserEmail: string;
  requiredApprovalDate: string;
  requiredOnSiteDate: string;
  leadTime: string;
  status: string;
  packageCode: string;
  qrUrl: string;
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
  { key: "market", label: "CPG market" },
  { key: "description", label: "Description" },
  { key: "costCode", label: "Cost code" },
  { key: "costCodeDescription", label: "Cost code description" },
  { key: "purchaserName", label: "Purchasing agent name" },
  { key: "purchaserEmail", label: "Purchasing agent email" },
  { key: "requiredApprovalDate", label: "Required approval date" },
  { key: "requiredOnSiteDate", label: "Required on job site date" },
  { key: "leadTime", label: "Lead time" },
  { key: "status", label: "Status" },
  { key: "packageCode", label: "Package ID" },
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
  const mark = await fs.readFile(path.join(process.cwd(), "assets", "company-mark-blue.png")).then((b) => doc.embedPng(b)).catch(() => null);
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

/** Company logo for the built-in cover: COMPANY_LOGO (PNG or JPG path) or assets/company-logo.png. */
async function loadLogo(): Promise<{ bytes: Uint8Array; png: boolean } | null> {
  const p = process.env.COMPANY_LOGO || path.join(process.cwd(), "assets", "company-logo.png");
  try {
    const bytes = new Uint8Array(await fs.readFile(p));
    return { bytes, png: !/\.je?pg$/i.test(p) };
  } catch {
    return null;
  }
}

/** Signature-style font for the CenterPark "Reviewed by" name (Great Vibes, SIL Open Font License). */
async function embedScriptFont(doc: PDFDocument, fallback: PDFFont): Promise<PDFFont> {
  try {
    doc.registerFontkit(fontkit);
    const bytes = await fs.readFile(path.join(process.cwd(), "assets", "fonts", "GreatVibes-Regular.ttf"));
    return await doc.embedFont(bytes, { subset: true });
  } catch {
    return fallback;
  }
}

const COMPANY_ADDRESS_DEFAULT = "302 Wingo Way, Suite 400|Mt. Pleasant, SC 29464|843-800-5311";

/**
 * CenterPark's certification, drawn as an inked rubber stamp: double border, slight tilt,
 * applied automatically to every package the app builds.
 */
function drawCertStamp(page: PDFPage, box: { cx: number; cy: number; w: number; h: number }, color: ReturnType<typeof rgb>, bold: PDFFont, reg: PDFFont, date: string, mark: PDFImage | null) {
  const ang = (-3 * Math.PI) / 180;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(cos, sin, -sin, cos, box.cx, box.cy));
  const { w, h } = box;
  const ink = { color, opacity: 0.92 };
  const center = (t: string, y: number, size: number, f: PDFFont) => page.drawText(t, { x: -f.widthOfTextAtSize(t, size) / 2, y, size, font: f, ...ink });
  const rule = (y: number) => page.drawLine({ start: { x: -w / 2 + 8, y }, end: { x: w / 2 - 8, y }, thickness: 0.6, ...ink });
  page.drawRectangle({ x: -w / 2, y: -h / 2, width: w, height: h, borderColor: color, borderWidth: 1.8, borderOpacity: 0.92 });
  page.drawRectangle({ x: -w / 2 + 3, y: -h / 2 + 3, width: w - 6, height: h - 6, borderColor: color, borderWidth: 0.6, borderOpacity: 0.92 });
  let y = h / 2 - 8;
  if (mark) {
    const mh = 13, mw = (mark.width / mark.height) * mh;
    y -= mh;
    page.drawImage(mark, { x: -mw / 2, y, width: mw, height: mh, opacity: 0.92 });
  }
  y -= 9;
  center("CENTERPARK GROUP", y, 8, bold);
  y -= 7.5;
  center("CONTRACTOR'S SUBMITTAL REVIEW", y, 4.6, bold);
  y -= 4;
  rule(y);
  y -= 6.5;
  const cert =
    "CENTERPARK GROUP HAS REVIEWED THIS SUBMITTAL AND THE SUPPORTING DOCUMENTATION AND BELIEVES IT TO BE IN GENERAL CONFORMANCE WITH THE CONTRACT DOCUMENTS. " +
    "REVIEW DOES NOT RELIEVE THE SUBCONTRACTOR OR SUPPLIER OF RESPONSIBILITY FOR DIMENSIONS, QUANTITIES, COORDINATION, OR COMPLIANCE WITH THE CONTRACT DOCUMENTS.";
  for (const l of wrap(cert, reg, 4.1, w - 16)) { center(l, y, 4.1, reg); y -= 5; }
  rule(-h / 2 + 18);
  center(`REVIEWED  ${date}`, -h / 2 + 8.5, 6.2, bold);
  page.pushOperators(popGraphicsState());
}

/** Review parties and the comment color each one is asked to use. */
const PARTIES = [
  { name: "CENTERPARK", ink: "BLUE", color: rgb(0.0, 0.34, 0.7), tint: rgb(0.92, 0.95, 0.99) },
  { name: "OWNER", ink: "RED", color: rgb(0.78, 0.1, 0.12), tint: rgb(0.99, 0.93, 0.93) },
  { name: "ARCHITECT", ink: "GREEN", color: rgb(0.09, 0.52, 0.24), tint: rgb(0.92, 0.97, 0.93) },
  { name: "ENGINEER", ink: "ORANGE", color: rgb(0.9, 0.44, 0.05), tint: rgb(0.99, 0.95, 0.9) },
];

/** Built-in CenterPark cover page, used when the project has no uploaded template. */
async function drawDefaultCover(d: CoverData) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const script = await embedScriptFont(doc, bold);
  const form = doc.getForm();
  const mark = await fs.readFile(path.join(process.cwd(), "assets", "company-mark-blue.png")).then((b) => doc.embedPng(b)).catch(() => null);
  const ink = rgb(0.1, 0.11, 0.13);
  const grey = rgb(0.42, 0.45, 0.5);
  const hair = rgb(0.82, 0.84, 0.87);
  const blue = ink; // the form itself stays black; only the CenterPark stamp is blue
  const red = PARTIES[1].color;
  const W = 612, M = 36, CW = W - 2 * M;
  const text = (t: string, x: number, y: number, size: number, font = reg, color = ink) =>
    page.drawText(safe(t), { x, y, size, font, color });
  const right = (t: string, xr: number, y: number, size: number, font = reg, color = ink) =>
    text(t, xr - font.widthOfTextAtSize(safe(t), size), y, size, font, color);
  const fit = (t: string, font: PDFFont, size: number, w: number) => {
    let s = safe(t);
    if (font.widthOfTextAtSize(s, size) <= w) return s;
    while (s.length > 1 && font.widthOfTextAtSize(s + "...", size) > w) s = s.slice(0, -1);
    return s + "...";
  };

  // Header: logo left, address right, black rule.
  const logo = await loadLogo();
  if (logo) {
    const img = logo.png ? await doc.embedPng(logo.bytes) : await doc.embedJpg(logo.bytes);
    const h = 34, w = (img.width / img.height) * h;
    page.drawImage(img, { x: M, y: 742, width: Math.min(w, 220), height: h });
  } else {
    text(d.companyName || "SUBMITTAL", M, 752, 18, bold);
  }
  const addr = (process.env.COMPANY_ADDRESS ?? COMPANY_ADDRESS_DEFAULT).split("|").filter(Boolean);
  addr.forEach((l, i) => right(l, W - M, 766 - i * 10, 7.5, reg, grey));
  page.drawRectangle({ x: M, y: 728, width: CW, height: 2, color: blue });

  // Title block.
  let y = 700;
  text("SUBMITTAL", M, y + 8, 7.5, bold, blue);
  text(d.submittalNumber, M, y - 16, 24, bold);
  const numW = bold.widthOfTextAtSize(safe(d.submittalNumber), 24);
  const rev = `REV ${d.revision}`;
  const pillW = bold.widthOfTextAtSize(rev, 10) + 16;
  page.drawRectangle({ x: M + numW + 12, y: y - 18, width: pillW, height: 20, color: d.revision > 0 ? red : ink });
  text(rev, M + numW + 20, y - 11.5, 10, bold, rgb(1, 1, 1));
  // QR code (opens this package in the app) and status at the right.
  let sx = W - M;
  if (d.qrUrl) {
    const qr = await doc.embedPng(await QRCode.toBuffer(d.qrUrl, { type: "png", margin: 0, width: 360, errorCorrectionLevel: "M" }));
    const q = 58;
    page.drawImage(qr, { x: W - M - q, y: y - 36, width: q, height: q });
    const cap = (t: string, yy: number, f = bold) => right(t, W - M, yy, 4.6, f, grey);
    cap("SCAN FOR LATEST REV", y - 43);
    cap("CENTERPARK INTERNAL USE ONLY", y - 49, reg);
    sx = W - M - q - 12;
  }
  right("STATUS", sx, y + 8, 7.5, bold, grey);
  right((d.status || "Open").toUpperCase(), sx, y - 6, 13, bold, blue);
  right(`Issued ${d.date}`, sx, y - 20, 8.5, reg, grey);
  if (d.packageCode) right(`ID ${d.packageCode}`, sx, y - 31, 7.5, bold, ink);
  y -= 40;
  if (d.qrUrl) y -= 6;
  const titleLines = wrap(safe(d.title), reg, 14, d.qrUrl ? CW - 80 : CW).slice(0, 2);
  for (const l of titleLines) { text(l, M, y, 14, reg); y -= 17; }
  y -= 8;

  // Information grid: 3 columns x 4 rows.
  const cells: [string, string, string?][] = [
    ["PROJECT", d.projectName],
    ["PROJECT NO.", d.projectNumber],
    ["CPG MARKET", d.market],
    ["SPEC SECTION", `${d.specSection}  ${d.specSectionName}`.trim()],
    ["SUBMITTAL TYPE", d.type],
    ["RESPONSIBLE SUBCONTRACTOR / VENDOR", d.vendor],
    ["CENTERPARK COST CODE", d.costCode, d.costCodeDescription],
    ["SUBMITTED BY", d.preparedBy, d.date],
    ["PURCHASING AGENT", d.purchaserName, d.purchaserEmail],
    ["REQUIRED APPROVAL", d.requiredApprovalDate],
    ["REQUIRED ON JOB SITE", d.requiredOnSiteDate],
    ["LEAD TIME", d.leadTime],
  ];
  // Wide outer columns for long text (spec section, subcontractor, purchaser email); narrow middle column.
  const colWs = [CW * 0.4, CW * 0.2, CW * 0.4];
  const colX = [M, M + colWs[0], M + colWs[0] + colWs[1]];
  const rowH = 34;
  const gridTop = y;
  cells.forEach(([label, value, sub], i) => {
    const cx = colX[i % 3], colW = colWs[i % 3], cy = gridTop - Math.floor(i / 3) * rowH;
    text(label, cx + 6, cy - 10, 6.5, bold, grey);
    text(fit(value || "-", bold, 9.5, colW - 12), cx + 6, cy - 22, 9.5, bold);
    if (sub) text(fit(sub, reg, 7, colW - 12), cx + 6, cy - 30.5, 7, reg, grey);
  });
  for (let r = 0; r <= 4; r++) page.drawLine({ start: { x: M, y: gridTop - r * rowH }, end: { x: W - M, y: gridTop - r * rowH }, thickness: r === 0 || r === 4 ? 0.9 : 0.5, color: r === 0 || r === 4 ? ink : hair });
  for (let c = 1; c < 3; c++) page.drawLine({ start: { x: colX[c], y: gridTop }, end: { x: colX[c], y: gridTop - 4 * rowH }, thickness: 0.5, color: hair });
  y = gridTop - 4 * rowH - 14;

  // Text sections with a colored side bar.
  const section = (label: string, body: string, color: typeof ink, maxLines: number) => {
    text(label, M, y, 7.5, bold, color);
    y -= 11;
    const lines = wrap(safe(body), reg, 8.5, CW - 14);
    const shown = lines.slice(0, maxLines);
    if (lines.length > maxLines) shown[maxLines - 1] = fit(shown[maxLines - 1] + " ...", reg, 8.5, CW - 14);
    const h = shown.length * 11 + 4;
    page.drawRectangle({ x: M, y: y - h + 9, width: 2.5, height: h, color });
    shown.forEach((l, i) => text(l, M + 10, y - i * 11, 8.5));
    y -= h + 10;
  };
  const desc = [d.description, d.remarks].filter(Boolean).join("\n");
  if (desc) section("DESCRIPTION / REMARKS", desc, blue, 4);
  if (d.revision > 0) section(`REVISION ${d.revision} - WHAT CHANGED  (revised sheets are flagged in red at the top corner)`, d.changeSummary || "See flagged sheets.", red, 7);
  else section("SUMMARY", d.changeSummary || "Initial submittal.", blue, 3);

  // Items included table, filling the space above the stamps.
  const stampTop = 238;
  const links: CoverLink[] = [];
  text("ITEMS INCLUDED", M, y, 7.5, bold, blue);
  right(`${d.pageCount} page${d.pageCount === 1 ? "" : "s"} plus this cover`, W - M, y, 7.5, reg, grey);
  y -= 6;
  page.drawRectangle({ x: M, y: y - 14, width: CW, height: 14, color: rgb(0.95, 0.96, 0.97) });
  text("NO.", M + 6, y - 10, 6.5, bold, grey);
  text("DOCUMENT", M + 34, y - 10, 6.5, bold, grey);
  right("PAGES", W - M - 6, y - 10, 6.5, bold, grey);
  y -= 14;
  const rowsFit = Math.max(1, Math.floor((y - stampTop - 14) / 13));
  const items = d.contents.length ? d.contents : [{ name: "-", pages: "" }];
  const shownItems = items.length > rowsFit ? items.slice(0, rowsFit - 1) : items;
  shownItems.forEach((c, i) => {
    y -= 13;
    links.push({ index: i, rect: [M, y, W - M, y + 13] });
    text(String(i + 1), M + 6, y + 3.5, 8.5, reg, grey);
    text(fit(c.name, reg, 8.5, CW - 110), M + 34, y + 3.5, 8.5);
    right(c.pages ? `pp. ${c.pages}` : "", W - M - 6, y + 3.5, 8.5);
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.4, color: hair });
  });
  if (shownItems.length < items.length) {
    y -= 13;
    text(`+ ${items.length - shownItems.length} more documents (see bookmarks / page footers)`, M + 34, y + 3.5, 8, reg, grey);
  }

  // Review stamps, one color per party.
  const gap = 8, sw = (CW - 3 * gap) / 4, sh = 190, sy = stampTop - sh;
  text("REVIEW STAMPS  -  each reviewer please comment in your assigned color", M, stampTop + 6, 7.5, bold, ink);
  PARTIES.forEach((p, i) => {
    const x = M + i * (sw + gap);
    page.drawRectangle({ x, y: sy, width: sw, height: sh, color: p.tint, borderColor: p.color, borderWidth: 0.8 });
    page.drawRectangle({ x, y: sy + sh - 26, width: sw, height: 26, color: p.color });
    text(p.name, x + 8, sy + sh - 13, 9, bold, rgb(1, 1, 1));
    text(`COMMENTS IN ${p.ink}`, x + 8, sy + sh - 22, 6, reg, rgb(1, 1, 1));
    let ly = sy + sh - 40;
    if (i === 0) {
      drawCertStamp(page, { cx: x + sw / 2, cy: sy + 103, w: sw - 14, h: 114 }, p.color, bold, reg, d.date, mark);
    } else {
      // Fillable: one choice per reviewer (a radio group, so picking one clears the others).
      const group = form.createRadioGroup(`${p.name.toLowerCase()}.action`);
      for (const opt of ["No exceptions taken", "Make corrections noted", "Revise and resubmit", "Rejected"]) {
        group.addOptionToPage(opt, page, { x: x + 6.5, y: ly - 1.5, width: 8, height: 8, borderColor: p.color, borderWidth: 0.7, backgroundColor: p.tint, textColor: p.color });
        text(opt, x + 19, ly, 7, reg, ink);
        ly -= 12;
      }
      // Fillable reviewer name and date.
      for (const [key, fy, fx] of [["reviewedBy", sy + 27, x + 7], ["date", sy + 7, x + 30]] as const) {
        const f = form.createTextField(`${p.name.toLowerCase()}.${key}`);
        f.addToPage(page, { x: fx, y: fy, width: x + sw - 7 - fx, height: 11, borderWidth: 0, backgroundColor: p.tint, textColor: p.color, font: reg });
        f.setFontSize(8);
      }
    }
    // Light hint in the open space where each party applies its stamp.
    const hint = "PLACE STAMP HERE";
    if (i > 0) text(hint, x + (sw - bold.widthOfTextAtSize(hint, 6.5)) / 2, sy + 68, 6.5, bold, rgb(0.74, 0.76, 0.79));
    // Signature and date lines at the bottom of every stamp.
    page.drawLine({ start: { x: x + 7, y: sy + 26 }, end: { x: x + sw - 7, y: sy + 26 }, thickness: 0.5, color: p.color });
    text("REVIEWED BY", x + 7, sy + 18, 5.8, bold, p.color);
    text("DATE", x + 7, sy + 6, 5.8, bold, p.color);
    page.drawLine({ start: { x: x + 30, y: sy + 6 }, end: { x: x + sw - 7, y: sy + 6 }, thickness: 0.5, color: p.color });
    // CenterPark signs its own stamp: the person who built the package, on the day it was built.
    if (i === 0) {
      const who = safe(d.preparedBy);
      if (who) {
        let size = 15;
        while (size > 8 && script.widthOfTextAtSize(who, size) > sw - 18) size -= 0.5;
        page.drawText(who, { x: x + 10, y: sy + 29, size, font: script, color: p.color });
      }
      text(d.date, x + 33, sy + 8, 7.5, reg, p.color);
    }
  });

  // Footer.
  page.drawLine({ start: { x: M, y: 32 }, end: { x: W - M, y: 32 }, thickness: 0.5, color: hair });
  text([d.submittalNumber, `Rev ${d.revision}`, d.packageCode, d.projectName].filter(Boolean).join("  |  "), M, 22, 7, reg, grey);
  right(`${d.companyName || "CenterPark Group"}  |  Submittal cover`, W - M, 22, 7, reg, grey);
  return { doc, links };
}

/** Clickable area of one "Items included" row on the cover, in cover-page coordinates. */
export type CoverLink = { index: number; rect: [number, number, number, number] };

export async function buildCover(d: CoverData, template?: { pdf: Uint8Array; fieldMap: Record<string, string> }): Promise<{ doc: PDFDocument; links: CoverLink[] }> {
  if (template && Object.keys(template.fieldMap).length) return { doc: await fillTemplate(template.pdf, template.fieldMap, d), links: [] };
  return drawDefaultCover(d);
}

/** Draws a red flag with "REV n" in the visual top-right corner of a page, allowing for page rotation. */
/** Makes rectangles on a page jump to other pages of the same document. */
export function addPageLinks(doc: PDFDocument, page: PDFPage, links: { rect: [number, number, number, number]; target: PDFPage }[]) {
  if (!links.length) return;
  const annots = links.map(({ rect, target }) =>
    doc.context.register(
      doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0], Dest: [target.ref, "Fit"] }),
    ),
  );
  const existing = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
  if (existing) annots.forEach((a) => existing.push(a));
  else page.node.set(PDFName.of("Annots"), doc.context.obj(annots));
}

/** Writes a flat bookmark list (the PDF outline) that opens with the document. */
export function addBookmarks(doc: PDFDocument, items: { title: string; target: PDFPage }[]) {
  if (!items.length) return;
  const ctx = doc.context;
  const outlineRef = ctx.nextRef();
  const refs = items.map(() => ctx.nextRef());
  items.forEach((it, i) => {
    const entry: Record<string, unknown> = { Title: PDFHexString.fromText(it.title), Parent: outlineRef, Dest: [it.target.ref, "Fit"] };
    if (i > 0) entry.Prev = refs[i - 1];
    if (i < items.length - 1) entry.Next = refs[i + 1];
    ctx.assign(refs[i], ctx.obj(entry as never));
  });
  ctx.assign(outlineRef, ctx.obj({ Type: "Outlines", First: refs[0], Last: refs[refs.length - 1], Count: items.length }));
  doc.catalog.set(PDFName.of("Outlines"), outlineRef);
  doc.catalog.set(PDFName.of("PageMode"), PDFName.of("UseOutlines"));
}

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
