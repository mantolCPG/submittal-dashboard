/**
 * Company email pattern: first initial + last name @ domain, e.g. Chip Becude -> cbecude@centerparkgroup.com.
 * Only for names that look like a person ("First Last"); team placeholders such as "Finance - DM" get no email.
 */
export function guessEmail(name: string, domain = process.env.PURCHASER_EMAIL_DOMAIN ?? "") {
  if (!domain) return "";
  const n = name.trim();
  if (!n || / - |\*|unassigned/i.test(n)) return "";
  const parts = n.split(/\s+/).filter(Boolean);
  if (parts.length < 2 || !parts.every((p) => /^[A-Za-z][A-Za-z'.-]*$/.test(p))) return "";
  const first = parts[0][0].toLowerCase();
  const last = parts[parts.length - 1].toLowerCase().replace(/[^a-z]/g, "");
  return last ? `${first}${last}@${domain}` : "";
}
