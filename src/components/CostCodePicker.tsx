"use client";
import { useTransition } from "react";
import { setSubmittalCostCode } from "@/app/actions/submittals";
import type { Candidate } from "@/lib/forma";

/** Dropdown on a required submittal row when its CSI division has several purchasers. Saves on change. */
export function CostCodePicker({ projectId, submittalId, candidates }: { projectId: string; submittalId: string; candidates: Candidate[] }) {
  const [pending, start] = useTransition();
  return (
    <select
      className="input max-w-[300px] py-1 text-xs"
      defaultValue=""
      disabled={pending}
      onChange={(e) => {
        const code = e.target.value;
        if (code) start(() => setSubmittalCostCode(projectId, submittalId, code, true));
      }}
    >
      <option value="">{pending ? "Saving…" : `Pick a cost code (${candidates.length})`}</option>
      {candidates.map((c) => (
        <option key={c.code} value={c.code}>
          {c.code} {c.description} · {c.purchaser}
        </option>
      ))}
    </select>
  );
}
