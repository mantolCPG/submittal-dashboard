import Anthropic from "@anthropic-ai/sdk";
import { sha256 } from "@/lib/pdf";

export type NewPage = { pageNumber: number; sourceFile: string; text: string; contentHash: string };
export type PriorPage = { pageNumber: number; sourceFile: string; text: string; textHash: string };
export type PageResult = NewPage & {
  textHash: string;
  status: "new" | "unchanged" | "changed" | "unreadable";
  matchedPage: number | null;
  added: string[];
  removed: string[];
};

const normalize = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
const words = (t: string) => normalize(t).split(" ").filter((w) => w.length > 1);

/** Hash used to decide "identical page": normalised text when there is text, else the drawing content. */
export function pageHash(text: string, contentHash: string) {
  const n = normalize(text);
  return n.length >= 20 ? `t:${sha256(n)}` : `c:${contentHash}`;
}

function similarity(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Word-level differences between two pages, keeping word order from each side, capped for readability. */
function wordDiff(oldText: string, newText: string, cap = 40) {
  const o = words(oldText), n = words(newText);
  const oc = new Map<string, number>(), nc = new Map<string, number>();
  for (const w of o) oc.set(w, (oc.get(w) ?? 0) + 1);
  for (const w of n) nc.set(w, (nc.get(w) ?? 0) + 1);
  const added: string[] = [], removed: string[] = [];
  const seenA = new Map<string, number>(), seenR = new Map<string, number>();
  for (const w of n) {
    const extra = (nc.get(w) ?? 0) - (oc.get(w) ?? 0);
    const used = seenA.get(w) ?? 0;
    if (extra > used && added.length < cap) { added.push(w); seenA.set(w, used + 1); }
  }
  for (const w of o) {
    const extra = (oc.get(w) ?? 0) - (nc.get(w) ?? 0);
    const used = seenR.get(w) ?? 0;
    if (extra > used && removed.length < cap) { removed.push(w); seenR.set(w, used + 1); }
  }
  return { added, removed };
}

/**
 * Compares every page of the new upload with every page of the prior revision.
 * Identical page -> unchanged. Close text match (>= 45% shared words) -> changed. Otherwise -> new.
 * Prior pages that nothing matched are returned as removed.
 */
export function comparePages(next: NewPage[], prior: PriorPage[]) {
  const priorByHash = new Map<string, PriorPage>();
  for (const p of prior) if (!priorByHash.has(p.textHash)) priorByHash.set(p.textHash, p);
  const priorSets = prior.map((p) => ({ p, set: new Set(words(p.text)) }));
  const used = new Set<number>();

  const results: PageResult[] = next.map((pg) => {
    const textHash = pageHash(pg.text, pg.contentHash);
    const exact = priorByHash.get(textHash);
    if (exact) {
      used.add(exact.pageNumber);
      return { ...pg, textHash, status: "unchanged", matchedPage: exact.pageNumber, added: [], removed: [] };
    }
    const set = new Set(words(pg.text));
    if (set.size < 5) {
      // Scanned or image-only page that differs from every prior page: flag it so a person checks it.
      return { ...pg, textHash, status: prior.length ? "unreadable" : "new", matchedPage: null, added: [], removed: [] };
    }
    let best: { p: PriorPage; s: number } | null = null;
    for (const { p, set: ps } of priorSets) {
      const s = similarity(set, ps);
      if (!best || s > best.s) best = { p, s };
    }
    if (best && best.s >= 0.45) {
      used.add(best.p.pageNumber);
      return { ...pg, textHash, status: "changed", matchedPage: best.p.pageNumber, ...wordDiff(best.p.text, pg.text) };
    }
    return { ...pg, textHash, status: "new", matchedPage: null, added: [], removed: [] };
  });

  const removed = prior.filter((p) => !used.has(p.pageNumber)).map((p) => ({ pageNumber: p.pageNumber, sourceFile: p.sourceFile, preview: p.text.slice(0, 120) }));
  return { results, removed };
}

/** Plain summary used when no Claude API key is set, and as the input Claude rewrites. */
export function basicSummary(results: PageResult[], removed: { pageNumber: number }[]) {
  const list = (ns: number[]) => ns.join(", ");
  const changed = results.filter((r) => r.status === "changed").map((r) => r.pageNumber);
  const added = results.filter((r) => r.status === "new").map((r) => r.pageNumber);
  const unreadable = results.filter((r) => r.status === "unreadable").map((r) => r.pageNumber);
  const parts: string[] = [];
  if (changed.length) parts.push(`Revised sheet${changed.length > 1 ? "s" : ""} ${list(changed)}.`);
  if (added.length) parts.push(`Added sheet${added.length > 1 ? "s" : ""} ${list(added)}.`);
  if (removed.length) parts.push(`Removed ${removed.length} sheet${removed.length > 1 ? "s" : ""} from the prior revision (prior pages ${list(removed.map((r) => r.pageNumber))}).`);
  if (unreadable.length) parts.push(`Sheet${unreadable.length > 1 ? "s" : ""} ${list(unreadable)} could not be read as text and differ from the prior revision; review by eye.`);
  if (!parts.length) parts.push("No content changes found compared with the prior revision.");
  return parts.join(" ");
}

/**
 * Asks Claude for a short narrative of what changed, for the cover page.
 * Falls back to the basic summary when ANTHROPIC_API_KEY is not set or the call fails.
 */
export async function narrativeSummary(
  ctx: { title: string; revision: number },
  results: PageResult[],
  removed: { pageNumber: number; sourceFile: string; preview: string }[],
) {
  const fallback = basicSummary(results, removed);
  if (!process.env.ANTHROPIC_API_KEY) return fallback;
  const touched = results.filter((r) => r.status !== "unchanged");
  if (!touched.length && !removed.length) return fallback;

  const detail = [
    ...touched.map((r) =>
      r.status === "changed"
        ? `Sheet ${r.pageNumber} (${r.sourceFile}), was sheet ${r.matchedPage}: words added: ${r.added.join(" ") || "none"} | words removed: ${r.removed.join(" ") || "none"}`
        : r.status === "new"
          ? `Sheet ${r.pageNumber} (${r.sourceFile}) is new. Text: ${r.text.slice(0, 600)}`
          : `Sheet ${r.pageNumber} (${r.sourceFile}) changed but has no readable text (scan or drawing).`,
    ),
    ...removed.map((r) => `Prior sheet ${r.pageNumber} (${r.sourceFile}) was removed. It began: ${r.preview}`),
  ].join("\n");

  try {
    const client = new Anthropic();
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 2000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system:
        "You write the revision summary on a construction submittal cover page. Write 2 to 5 plain sentences for an architect reviewing a resubmittal. " +
        "Say what changed on which sheet (model numbers, sizes, finishes, quantities, notes), using the sheet numbers given. " +
        "Use only the differences provided; when a change is unclear, say the sheet was revised without guessing. No headings, bullets or preamble.",
      messages: [{ role: "user", content: `Submittal: ${ctx.title}\nThis is revision ${ctx.revision}.\nPage-level differences from the prior revision:\n${detail}` }],
    });
    if (response.stop_reason === "refusal") return fallback;
    const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    return text || fallback;
  } catch (err) {
    console.error("Change narrative failed; using the basic summary.", err);
    return fallback;
  }
}
