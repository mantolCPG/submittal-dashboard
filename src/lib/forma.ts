import type { RequiredSubmittal, CostCodeAssignment, CostCodeCsi } from "@prisma/client";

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

/**
 * Finds the purchasing agent for a spec section: spec section -> cost code (company map) -> agent (project).
 * An exact section match wins; otherwise the longest mapped prefix (e.g. "0921" or division "09").
 */
export function makeManagerResolver(map: CostCodeCsi[], assignments: CostCodeAssignment[]) {
  const byCode = new Map(assignments.map((a) => [a.costCode.trim(), a]));
  const entries = map.map((m) => ({ csi: squash(m.csiCode), costCode: m.costCode.trim() }));
  return (specSection: string) => {
    const s = squash(specSection);
    let best: { csi: string; costCode: string } | undefined;
    for (const e of entries) {
      if (s.startsWith(e.csi) && (!best || e.csi.length > best.csi.length)) best = e;
    }
    if (!best) return { costCode: null, agent: null };
    return { costCode: best.costCode, agent: byCode.get(best.costCode) ?? null };
  };
}

export function effectiveManager(
  s: Pick<RequiredSubmittal, "manager" | "specSection">,
  resolve: ReturnType<typeof makeManagerResolver>,
) {
  if (s.manager) return { value: s.manager, source: "override" as const, costCode: null };
  const r = resolve(s.specSection);
  return { value: r.agent?.agentEmail ?? "", source: r.agent ? ("map" as const) : ("missing" as const), costCode: r.costCode };
}
