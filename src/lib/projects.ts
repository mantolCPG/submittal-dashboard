/** Column heading for a project in spreadsheets, e.g. "2401 - Riverside Townhomes". */
export const projectHeader = (p: { number: string; name: string }) => (p.number ? `${p.number} - ${p.name}` : p.name);

/** Reads a Yes/No style cell: true, false, or null when blank or unclear. */
export function yesNo(v: string | undefined): boolean | null {
  const t = (v ?? "").trim().toLowerCase();
  if (!t) return null;
  if (["yes", "y", "x", "true", "1", "\u2713", "\u2714", "checked"].includes(t)) return true;
  if (["no", "n", "false", "0", "-"].includes(t)) return false;
  return null;
}
