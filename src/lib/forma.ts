import type { RequiredSubmittal, CostCodeAssignment, CostCodeCsi, CostCode, Purchaser } from "@prisma/client";

/**
 * Autodesk Forma (ACC Build) submittal item import columns, in order.
 * Taken from the "Autodesk Template" tab of the Submittal Log Generator V3.
 */
export const FORMA_COLUMNS = [
  { key: "specSection", header: "Spec Section #" },
  { key: "specSectionName", header: "Spec Section Name" },
  { key: "subSpecSection", header: "Sub Spec Section" },
  { key: "title", header: "Title" },
  { key: "description", header: "Description" },
  { key: "type", header: "Submittal Type" },
  { key: "priority", header: "Priority" },
  { key: "responsibleContractor", header: "Responsible Contractor" },
  { key: "submitterDueDate", header: "Submitter Due Date" },
  { key: "manager", header: "Manager" },
  { key: "managerDueDate", header: "Manager Due Date" },
  { key: "watchers", header: "Watchers" },
  { key: "requiredDate", header: "Required Date" },
  { key: "requiredApprovalDate", header: "Required Approval Date" },
  { key: "requiredOnJobSiteDate", header: "Required on Job Site Date" },
  { key: "leadTimeDays", header: "Lead Time (Days)" },
] as const;

export type FormaKey = (typeof FORMA_COLUMNS)[number]["key"];

/** Header spellings accepted when uploading a required submittal list. */
export const SUBMITTAL_UPLOAD_FIELDS: Record<FormaKey, string[]> = {
  specSection: ["Spec Section #", "Spec Section", "Spec Section Number", "CSI Code", "Section"],
  specSectionName: ["Spec Section Name", "Section Name", "Section Title", "Spec Section Title"],
  subSpecSection: ["Sub Spec Section", "Sub Section"],
  title: ["Title", "Submittal Title", "Name"],
  description: ["Description", "Scope", "Scope Description"],
  type: ["Submittal Type", "Type"],
  priority: ["Priority"],
  responsibleContractor: ["Responsible Contractor", "Subcontractor", "Vendor"],
  submitterDueDate: ["Submitter Due Date"],
  manager: ["Manager", "Submittal Manager", "Purchasing Agent"],
  managerDueDate: ["Manager Due Date"],
  watchers: ["Watchers"],
  requiredDate: ["Required Date"],
  requiredApprovalDate: ["Required Approval Date"],
  requiredOnJobSiteDate: ["Required on Job Site Date", "Required On Site Date"],
  leadTimeDays: ["Lead Time (Days)", "Lead Time"],
};

const squash = (code: string) => code.replace(/\s+/g, "");
export const divisionOf = (specSection: string) => squash(specSection).slice(0, 2);
export const isUnassigned = (name: string) => !name.trim() || /unassigned/i.test(name);

export type ManagerData = {
  links: CostCodeCsi[]; // spec section (or prefix) -> cost code, company-wide
  costCodes: CostCode[]; // company cost code master
  purchasers: Purchaser[];
  overrides: CostCodeAssignment[]; // per-project purchaser overrides by cost code
};

export type Candidate = { code: string; description: string; purchaser: string };

export type ManagerResult = {
  value: string; // email for Forma's Manager column ("" if unknown)
  name: string; // purchaser name for display and the cover page
  costCode: string | null;
  source: "override" | "chosen" | "linked" | "division" | "choose" | "missing";
  problem: string | null; // shown as a warning on the row
  candidates: Candidate[]; // when source is "choose": the division's active cost codes
};

/**
 * Works out the purchasing agent (Forma "Manager") for a required submittal:
 * 1. a manager typed on the row wins;
 * 2. a cost code chosen on the row;
 * 3. a company link from the spec section (longest matching prefix) to a cost code;
 * 4. the CSI division: if every active cost code in it has the same purchaser, use that purchaser;
 *    otherwise the row asks the project admin to pick one of the division's cost codes.
 * A project override on a cost code replaces the company purchaser for that project.
 */
export function makeManagerResolver(d: ManagerData) {
  const codeMap = new Map(d.costCodes.map((c) => [c.code.trim(), c]));
  const people = new Map(d.purchasers.map((p) => [p.name.trim().toLowerCase(), p]));
  const overrides = new Map(d.overrides.map((o) => [o.costCode.trim(), o]));
  const links = d.links.map((l) => ({ csi: squash(l.csiCode), costCode: l.costCode.trim() }));
  const byDivision = new Map<string, CostCode[]>();
  for (const c of d.costCodes) if (c.active) byDivision.set(c.division, [...(byDivision.get(c.division) ?? []), c]);

  const forCode = (code: string, source: ManagerResult["source"]): ManagerResult => {
    const o = overrides.get(code);
    if (o && (o.agentEmail || o.agentName)) {
      return { value: o.agentEmail, name: o.agentName || o.agentEmail, costCode: code, source, problem: o.agentEmail ? null : `No email for ${o.agentName}`, candidates: [] };
    }
    const cc = codeMap.get(code);
    const pname = cc?.purchaserName ?? "";
    if (!cc) return { value: "", name: "", costCode: code, source: "missing", problem: `Cost code ${code} is not in the cost code master`, candidates: [] };
    if (isUnassigned(pname)) return { value: "", name: "", costCode: code, source: "missing", problem: `No purchaser assigned to ${code}`, candidates: [] };
    const p = people.get(pname.trim().toLowerCase());
    return { value: p?.email ?? "", name: pname, costCode: code, source, problem: p?.email ? null : `No email for ${pname}`, candidates: [] };
  };

  return (s: Pick<RequiredSubmittal, "manager" | "specSection" | "costCode">): ManagerResult => {
    if (s.manager) return { value: s.manager, name: s.manager, costCode: s.costCode || null, source: "override", problem: null, candidates: [] };
    if (s.costCode) return forCode(s.costCode.trim(), "chosen");

    const sec = squash(s.specSection);
    let best: { csi: string; costCode: string } | undefined;
    for (const l of links) if (sec.startsWith(l.csi) && (!best || l.csi.length > best.csi.length)) best = l;
    if (best) return forCode(best.costCode, "linked");

    const inDiv = byDivision.get(divisionOf(s.specSection)) ?? [];
    const assigned = inDiv.filter((c) => !isUnassigned(c.purchaserName));
    const names = new Set(assigned.map((c) => c.purchaserName.trim().toLowerCase()));
    if (names.size === 1) return forCode(assigned[0].code, "division");
    if (names.size > 1) {
      return {
        value: "",
        name: "",
        costCode: null,
        source: "choose",
        problem: "Pick a cost code",
        candidates: assigned
          .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
          .map((c) => ({ code: c.code, description: c.description, purchaser: c.purchaserName })),
      };
    }
    return { value: "", name: "", costCode: null, source: "missing", problem: `No active cost code in division ${divisionOf(s.specSection)}`, candidates: [] };
  };
}

/** Loads everything the resolver needs for one project. */
export async function loadManagerResolver(projectId: string) {
  const { prisma } = await import("@/lib/db");
  const [links, costCodes, purchasers, overrides] = await Promise.all([
    prisma.costCodeCsi.findMany(),
    prisma.costCode.findMany(),
    prisma.purchaser.findMany(),
    prisma.costCodeAssignment.findMany({ where: { projectId } }),
  ]);
  return makeManagerResolver({ links, costCodes, purchasers, overrides });
}
