"use client";
import { useMemo, useState } from "react";

export type CostCodeRow = { code: string; description: string; division: string; purchaser: string; email: string; bundle: string; notes: string; active: boolean };
type Key = "code" | "description" | "division" | "purchaser" | "bundle";

export function CostCodeTable({ rows }: { rows: CostCodeRow[] }) {
  const [q, setQ] = useState("");
  const [division, setDivision] = useState("");
  const [purchaser, setPurchaser] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "code", dir: 1 });

  const divisions = useMemo(() => [...new Set(rows.map((r) => r.division).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [rows]);
  const purchasers = useMemo(() => [...new Set(rows.map((r) => r.purchaser).filter(Boolean))].sort(), [rows]);

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows
      .filter((r) => showInactive || r.active)
      .filter((r) => !division || r.division === division)
      .filter((r) => !purchaser || r.purchaser === purchaser)
      .filter((r) => !n || [r.code, r.description, r.division, r.purchaser, r.email, r.bundle, r.notes].some((v) => v.toLowerCase().includes(n)))
      .sort((a, b) => a[sort.key].localeCompare(b[sort.key], undefined, { numeric: true, sensitivity: "base" }) * sort.dir);
  }, [rows, q, division, purchaser, showInactive, sort]);

  const th = (key: Key, label: string) => (
    <th className="px-4 py-2.5 font-medium">
      <button type="button" onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === 1 ? -1 : 1 }))} className={`inline-flex items-center gap-1 hover:text-white ${sort.key === key ? "text-white" : ""}`}>
        {label}<span className="text-[10px] opacity-70">{sort.key === key ? (sort.dir === 1 ? "▲" : "▼") : ""}</span>
      </button>
    </th>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code, description, purchaser, scope bundle..." className="input min-w-64 flex-1" autoFocus />
        <select value={division} onChange={(e) => setDivision(e.target.value)} className="input w-56">
          <option value="">All CSI divisions</option>
          {divisions.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select value={purchaser} onChange={(e) => setPurchaser(e.target.value)} className="input w-48">
          <option value="">All purchasers</option>
          {purchasers.map((p) => <option key={p}>{p}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-[13px] text-slate-500"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive</label>
        <span className="text-[12px] text-slate-500">{shown.length} of {rows.length}</span>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-[12px] text-slate-500">
            <tr className="border-b border-white/8">
              {th("code", "Cost code")}
              {th("description", "Description")}
              {th("division", "CSI division")}
              {th("purchaser", "Purchaser")}
              {th("bundle", "Scope bundle")}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.code} className={`border-b border-white/5 last:border-0 hover:bg-white/[0.03] ${r.active ? "" : "opacity-50"}`}>
                <td className="whitespace-nowrap px-4 py-2.5 font-medium tabular-nums text-white">{r.code}</td>
                <td className="px-4 py-2.5 text-slate-300">{r.description}{r.notes && <div className="text-[12px] text-slate-500">{r.notes}</div>}</td>
                <td className="px-4 py-2.5 text-slate-400">{r.division || "-"}</td>
                <td className="px-4 py-2.5">
                  <div className="text-slate-300">{r.purchaser || <span className="text-amber-700">Unassigned</span>}</div>
                  {r.email && <a href={`mailto:${r.email}`} className="text-[12px] text-slate-500 hover:text-brand-700">{r.email}</a>}
                </td>
                <td className="px-4 py-2.5 text-slate-400">{r.bundle || "-"}</td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">{rows.length ? "No cost codes match." : "No cost codes loaded yet. A company admin can upload the cost code master in Company settings."}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
