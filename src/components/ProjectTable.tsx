"use client";
import Link from "next/link";
import { useMemo, useState } from "react";

export type ProjectRow = {
  id: string;
  name: string;
  number: string;
  market: string;
  submittals: number;
  packaged: number;
  members: number;
  created: string; // ISO
  lastActivity: string | null; // ISO
};

type Key = "name" | "number" | "market" | "progress" | "submittals" | "members" | "lastActivity" | "created";

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "-");

export function ProjectTable({ rows, markets }: { rows: ProjectRow[]; markets: readonly string[] }) {
  const [q, setQ] = useState("");
  const [market, setMarket] = useState("");
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "lastActivity", dir: -1 });

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const val = (r: ProjectRow): string | number => {
      switch (sort.key) {
        case "progress": return r.submittals ? r.packaged / r.submittals : -1;
        case "lastActivity": return r.lastActivity ?? r.created;
        default: return r[sort.key];
      }
    };
    return rows
      .filter((r) => !market || r.market === market)
      .filter((r) => !needle || [r.name, r.number, r.market].some((v) => v.toLowerCase().includes(needle)))
      .sort((a, b) => {
        const x = val(a), y = val(b);
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
        return c * sort.dir;
      });
  }, [rows, q, market, sort]);

  const usedMarkets = [...new Set([...markets, ...rows.map((r) => r.market).filter(Boolean)])];
  const th = (key: Key, label: string, cls = "") => (
    <th className={`px-4 py-2.5 font-medium ${cls}`}>
      <button
        type="button"
        onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === "name" || key === "number" || key === "market" ? 1 : -1 }))}
        className={`inline-flex items-center gap-1 hover:text-white ${sort.key === key ? "text-white" : ""}`}
      >
        {label}
        <span className="text-[10px] opacity-70">{sort.key === key ? (sort.dir === 1 ? "▲" : "▼") : ""}</span>
      </button>
    </th>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-64 flex-1">
          <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 1 0 3.47 9.77l3.63 3.63a.75.75 0 1 0 1.06-1.06l-3.63-3.63A5.5 5.5 0 0 0 9 3.5ZM5 9a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z" clipRule="evenodd" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects by name, number or market" className="input pl-9" autoFocus />
        </div>
        <select value={market} onChange={(e) => setMarket(e.target.value)} className="input w-48">
          <option value="">All markets</option>
          {usedMarkets.map((m) => <option key={m}>{m}</option>)}
        </select>
        <span className="text-[12px] text-slate-500">{shown.length} of {rows.length}</span>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-[12px] text-slate-500">
            <tr className="border-b border-white/8">
              {th("name", "Project")}
              {th("number", "Number")}
              {th("market", "Market")}
              {th("progress", "Packaged", "w-56")}
              {th("members", "Members", "text-right")}
              {th("lastActivity", "Last activity")}
              {th("created", "Created")}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const pct = r.submittals ? Math.round((r.packaged / r.submittals) * 100) : 0;
              return (
                <tr key={r.id} className="group border-b border-white/5 last:border-0 hover:bg-white/[0.03]">
                  <td className="px-4 py-3"><Link href={`/projects/${r.id}`} className="font-medium text-white group-hover:text-brand-700">{r.name}</Link></td>
                  <td className="px-4 py-3 tabular-nums text-slate-400">{r.number || "-"}</td>
                  <td className="px-4 py-3 text-slate-400">{r.market || "-"}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "linear-gradient(90deg, #0a84ff, #5e5ce6)" }} />
                      </div>
                      <span className="w-16 text-right text-[12px] tabular-nums text-slate-400">{r.packaged} / {r.submittals}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-400">{r.members}</td>
                  <td className="px-4 py-3 text-slate-400">{fmt(r.lastActivity)}</td>
                  <td className="px-4 py-3 text-slate-400">{fmt(r.created)}</td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">{rows.length ? "No projects match." : "No projects yet."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
