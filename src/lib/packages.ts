import type { Package, Project, RequiredSubmittal, User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getFile, putFile } from "@/lib/storage";
import { toPdf, extractPageTexts, pageContentHash, buildCover, addPageLinks, addBookmarks, drawRevisionFlag, drawFooter, sha256, PDFDocument, StandardFonts, type CoverData } from "@/lib/pdf";
import { comparePages, narrativeSummary, type PriorPage } from "@/lib/revisions";
import { loadManagerResolver } from "@/lib/forma";

/** Submittal number in the V3 style: spec section plus a 2-digit count within that section, e.g. "09 21 16-02". */
export async function submittalNumber(s: RequiredSubmittal) {
  const same = await prisma.requiredSubmittal.findMany({
    where: { projectId: s.projectId, specSection: s.specSection },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const idx = same.findIndex((x) => x.id === s.id) + 1;
  return `${s.specSection}-${String(idx || 1).padStart(2, "0")}`;
}

/** Public base URL of the app, used for QR codes. Set APP_URL to the final address before go-live. */
export const appUrl = () => (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || process.env.AUTH_URL || "http://localhost:3000").replace(/\/+$/, "");

/** Link a package's QR code points to. */
export const packageLink = (code: string) => `${appUrl()}/p/${encodeURIComponent(code)}`;

/**
 * Company-wide package ID: CPG-<project no.>-<spec section>-<nn>-R<rev>, e.g. CPG-24117-334900-01-R1.
 * Readable on a call, unique across every project; a letter is added in the rare case of a clash.
 */
export async function makePackageCode(project: Project, num: string, revision: number) {
  const proj = project.number.replace(/[^A-Za-z0-9]/g, "").toUpperCase() || project.id.slice(-6).toUpperCase();
  const sub = num.replace(/\s+/g, "").replace(/[^A-Za-z0-9-]/g, "").toUpperCase();
  const base = `CPG-${proj}-${sub}-R${revision}`;
  for (let i = 0; i < 26; i++) {
    const code = i ? `${base}${String.fromCharCode(65 + i)}` : base;
    if (!(await prisma.package.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  return `${base}-${Date.now().toString(36).toUpperCase()}`;
}

const fmtDate = (v: Date | null) => (v ? v.toLocaleDateString("en-US", { timeZone: "UTC" }) : "");

async function coverData(pkg: Package, s: RequiredSubmittal, project: Project, creator: User, contents: CoverData["contents"]): Promise<CoverData> {
  const mgr = (await loadManagerResolver(project.id))(s);
  return {
    companyName: (process.env.COMPANY_NAME ?? "").replace(/CenterPark/gi, "Center Park"), // always two words
    projectName: project.name,
    projectNumber: project.number,
    submittalNumber: await submittalNumber(s),
    revision: pkg.revision,
    specSection: s.specSection,
    specSectionName: s.specSectionName,
    title: s.title,
    type: s.type,
    vendor: pkg.vendor || s.responsibleContractor,
    manager: mgr.name && mgr.value && mgr.name !== mgr.value ? `${mgr.name} (${mgr.value})` : mgr.name || mgr.value,
    market: project.market,
    description: s.description,
    costCode: mgr.costCode ?? "",
    costCodeDescription: mgr.costCode ? (await prisma.costCode.findUnique({ where: { code: mgr.costCode } }))?.description ?? "" : "",
    purchaserName: mgr.name || "",
    purchaserEmail: mgr.value && mgr.value !== mgr.name ? mgr.value : "",
    requiredApprovalDate: fmtDate(s.requiredApprovalDate),
    requiredOnSiteDate: fmtDate(s.requiredOnJobSiteDate),
    leadTime: s.leadTimeDays != null ? `${s.leadTimeDays} days` : "",
    status: "Open",
    packageCode: pkg.code ?? "",
    qrUrl: pkg.code ? packageLink(pkg.code) : "",
    preparedBy: creator.name ?? creator.email,
    date: pkg.createdAt.toLocaleDateString("en-US"),
    pageCount: pkg.pageCount,
    contents,
    changeSummary: pkg.changeSummary,
    remarks: pkg.remarks,
  };
}

/** Puts the cover on top of the stored body and saves the final package PDF. Re-run after editing the summary. */
export async function renderFinal(packageId: string) {
  const pkg = await prisma.package.findUniqueOrThrow({
    where: { id: packageId },
    include: { submittal: { include: { project: { include: { coverTemplate: true } } } }, createdBy: true, files: { orderBy: { sortOrder: "asc" } }, pages: { orderBy: { pageNumber: "asc" } } },
  });
  if (!pkg.bodyFileKey) throw new Error("Package has no body file");
  const project = pkg.submittal.project;
  if (!pkg.code) pkg.code = (await prisma.package.update({ where: { id: pkg.id }, data: { code: await makePackageCode(project, await submittalNumber(pkg.submittal), pkg.revision) } })).code;

  // Page ranges per source file for the contents list.
  const contents: CoverData["contents"] = [];
  for (const f of pkg.files) {
    const ps = pkg.pages.filter((p) => p.sourceFile === f.fileName).map((p) => p.pageNumber);
    if (ps.length) contents.push({ name: f.fileName.replace(/\.[A-Za-z0-9]{2,5}$/, ""), pages: ps.length > 1 ? `${ps[0]}-${ps[ps.length - 1]}` : `${ps[0]}` });
  }

  const data = await coverData(pkg, pkg.submittal, project, pkg.createdBy, contents);
  const tpl = project.coverTemplate;
  const { doc: cover, links } = await buildCover(data, tpl ? { pdf: new Uint8Array(await getFile(tpl.fileKey)), fieldMap: tpl.fieldMap as Record<string, string> } : undefined);

  // Build on the cover document itself so its fillable stamp fields survive the merge.
  const out = cover;
  const coverPages = out.getPageCount();
  const body = await PDFDocument.load(await getFile(pkg.bodyFileKey), { ignoreEncryption: true });
  for (const p of await out.copyPages(body, body.getPageIndices())) out.addPage(p);

  // Contents rows on the cover jump to each document, and bookmarks mirror the contents list.
  const pages = out.getPages();
  const startOf = (c: CoverData["contents"][number]) => pages[coverPages + Number(c.pages.split("-")[0]) - 1];
  addPageLinks(out, pages[0], links.filter((l) => contents[l.index] && startOf(contents[l.index])).map((l) => ({ rect: l.rect, target: startOf(contents[l.index]) })));
  addBookmarks(out, [
    { title: `Cover - ${data.submittalNumber} Rev ${pkg.revision}`, target: pages[0] },
    ...contents.filter((c) => startOf(c)).map((c, i) => ({ title: `${i + 1}. ${c.name} (pp. ${c.pages})`, target: startOf(c) })),
  ]);
  out.setTitle(`${data.submittalNumber} Rev ${pkg.revision} - ${pkg.submittal.title}`);
  const bytes = await out.save();

  const key = await putFile(`projects/${project.id}/packages/${pkg.id}`, `${data.submittalNumber} Rev ${pkg.revision} - ${pkg.submittal.title}.pdf`, bytes);
  await prisma.package.update({ where: { id: pkg.id }, data: { mergedFileKey: key } });
  return key;
}

/**
 * Builds a new package (revision) for a required submittal from the vendor's files:
 * converts to PDF, merges, compares with the prior revision, flags changed pages, writes the summary, adds the cover.
 */
export async function buildPackage(opts: {
  submittalId: string;
  user: User;
  files: { name: string; data: Uint8Array }[];
  vendor: string;
  remarks: string;
}) {
  const s = await prisma.requiredSubmittal.findUniqueOrThrow({ where: { id: opts.submittalId }, include: { project: true } });
  const prior = await prisma.package.findFirst({ where: { submittalId: s.id }, orderBy: { revision: "desc" }, include: { pages: true } });
  const revision = prior ? prior.revision + 1 : 0;

  // 1. Convert and merge vendor files into one body document.
  const body = await PDFDocument.create();
  const pageMeta: { sourceFile: string }[] = [];
  const stored: { fileName: string; fileKey: string; sha256: string }[] = [];
  const prefix = `projects/${s.projectId}/submittals/${s.id}/rev${revision}`;
  for (const f of opts.files) {
    const fileKey = await putFile(prefix, f.name, f.data);
    stored.push({ fileName: f.name, fileKey, sha256: sha256(f.data) });
    const pdf = await PDFDocument.load(await toPdf(f.name, f.data), { ignoreEncryption: true });
    for (const p of await body.copyPages(pdf, pdf.getPageIndices())) {
      body.addPage(p);
      pageMeta.push({ sourceFile: f.name });
    }
  }
  if (!pageMeta.length) throw new Error("The uploaded files have no pages.");

  // 2. Read every page and compare with the prior revision.
  const unflagged = await body.save();
  const texts = await extractPageTexts(unflagged);
  const pages = body.getPages().map((p, i) => ({ pageNumber: i + 1, sourceFile: pageMeta[i].sourceFile, text: texts[i] ?? "", contentHash: pageContentHash(p) }));
  const priorPages: PriorPage[] = prior?.pages.map((p) => ({ pageNumber: p.pageNumber, sourceFile: p.sourceFile, text: p.text, textHash: p.textHash })) ?? [];
  const { results, removed } = comparePages(pages, priorPages);
  const changeSummary = prior ? await narrativeSummary({ title: s.title, revision }, results, removed) : "";

  // 3. Flag changed and new pages (only on resubmittals), stamp a footer on every page.
  const font = await body.embedFont(StandardFonts.HelveticaBold);
  const num = await submittalNumber(s);
  const code = await makePackageCode(s.project, num, revision);
  body.getPages().forEach((p, i) => {
    if (prior && results[i].status !== "unchanged") drawRevisionFlag(p, font, revision);
    drawFooter(p, font, `${num}  Rev ${revision}  |  ${code}  |  Page ${i + 1} of ${pages.length}`);
  });
  const bodyKey = await putFile(prefix, "body.pdf", await body.save());

  // 4. Save the record, then add the cover.
  const pkg = await prisma.package.create({
    data: {
      submittalId: s.id,
      revision,
      code,
      vendor: opts.vendor || s.responsibleContractor,
      remarks: opts.remarks,
      changeSummary,
      bodyFileKey: bodyKey,
      pageCount: pages.length,
      removedPages: removed,
      createdById: opts.user.id,
      files: { create: stored.map((f, i) => ({ ...f, sortOrder: i })) },
      pages: {
        create: results.map((r) => ({ pageNumber: r.pageNumber, sourceFile: r.sourceFile, textHash: r.textHash, text: r.text, status: prior ? r.status : "new", matchedPage: r.matchedPage })),
      },
    },
  });
  await renderFinal(pkg.id);
  return pkg;
}
