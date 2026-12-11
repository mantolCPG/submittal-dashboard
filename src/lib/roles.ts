/** Company-wide roles. Project membership (admin or member) still decides which projects a person sees. */
export const ROLES = [
  { key: "COMPANY_ADMIN", label: "Company Admin", blurb: "Everything: company lists, cost codes, purchasers, cover pages, users, and every project." },
  { key: "PROJECT_ADMIN", label: "Project Admin", blurb: "Creates projects, sets up required submittals, invites members and downloads the Forma import." },
  { key: "MEMBER", label: "Project Member", blurb: "Uploads vendor documents and builds submittal packages on the projects they belong to." },
] as const;

export type Role = (typeof ROLES)[number]["key"];

export const roleLabel = (r: string) => ROLES.find((x) => x.key === r)?.label ?? "Project Member";

/** Accepts "Company Admin", "company_admin", "Project Member", "member", etc. */
export function parseRole(v: string): Role | null {
  const n = v.toLowerCase().replace(/[^a-z]/g, "");
  if (!n) return null;
  if (n.includes("company")) return "COMPANY_ADMIN";
  if (n.includes("admin")) return "PROJECT_ADMIN";
  if (n.includes("member") || n === "user") return "MEMBER";
  return null;
}

/** Role a person gets on a project they are added to, from their company role. */
export const projectRoleFor = (r: string) => (r === "MEMBER" ? "MEMBER" : "ADMIN");
