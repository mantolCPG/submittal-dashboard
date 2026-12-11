"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { generateFromSelection } from "@/app/actions/submittals";

type Section = { code: string; division: string; title: string; scope: string };
type Type = { name: string; formaName: string; defaultOn: boolean };

export function Selector({ projectId, sections, types, existing }: { projectId: string; sections: Section[]; types: Type[]; existing: string[] }) {
  const router = useRouter();
  const have = useMemo(() => new Set(existing), [existing]);
  const defaults = types.filter((t) => t.defaultOn).map((t) => t.name);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");

  const divisions = useMemo(() => {
    const m = new Map<string, Section[]>();
    const needle = q.toLowerCase();
    for (const s of sections) {
      if (needle && !`${s.code} ${s.title} ${s.scope}`.toLowerCase().includes(needle)) continue;
      m.set(s.division, [...(m.get(s.division) ?? []), s]);
    }
    return [...m.entries()];
  }, [sections, q]);

  const rowCount = Object.values(picked).reduce((n, t) => n + t.length, 0);
  const toggleSection = (code: string) =>
    setPicked((p) => {
      const n = { ...p };
      if (n[code]) delete n[code];
      else n[code] = defaults.length ? [...defaults] : [types[0]?.name].filter(Boolean);
      return n;
    });
  const toggleType = (code: string, t: string) =>
    setPicked((p) => {
      const cur = p[code] ?? [];
      const next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t];
      const n = { ...p };
      if (next.length) n[code] = next;
      else delete n[code];
      return n;
    });

  const submit = () =>
    start(async () => {
      const res = await generateFromSelection(projectId, Object.entries(picked).map(([code, types]) => ({ code, types })), mode);
      setMsg(`Added ${res.added} rows.`);
      router.push(`/projects/${projectId}`);
    });

  return (
    <div className="space-y-4">
      <div className="card sticky top-0 z-10 flex flex-wrap items-center gap-3 p-3">
        <input className="input max-w-xs" placeholder="Search sections, e.g. drywall or 09 21" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" onClick={() => setOpen(Object.fromEntries(divisions.map(([d]) => [d, true])))}>Expand all</button>
        <button className="btn" onClick={() => setOpen({})}>Collapse all</button>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <span>
            <b>{Object.keys(picked).length}</b> sections, <b>{rowCount}</b> rows
          </span>
          <select className="input w-auto" value={mode} onChange={(e) => setMode(e.target.value as "append" | "replace")}>
            <option value="append">Add to the list</option>
            <option value="replace">Replace the list</option>
          </select>
          <button className="btn-primary" disabled={!rowCount || pending} onClick={submit}>
            {pending ? "Adding…" : "Add to required submittals"}
          </button>
        </div>
      </div>
      {msg && <p className="text-sm text-green-700">{msg}</p>}
      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th className="w-10">Select</th><th>CSI code</th><th>Spec section</th>
              {types.map((t) => <th key={t.name} className="text-center">{t.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {divisions.map(([div, secs]) => {
              const isOpen = open[div] || !!q;
              const sel = secs.filter((s) => picked[s.code]).length;
              return (
                <DivisionRows key={div}>
                  <tr className="cursor-pointer bg-slate-100 hover:bg-slate-200" onClick={() => setOpen((o) => ({ ...o, [div]: !o[div] }))}>
                    <td className="text-center font-mono">{isOpen ? "−" : "+"}</td>
                    <td colSpan={2 + types.length} className="font-semibold">
                      {div} <span className="ml-2 text-xs font-normal text-slate-500">{sel} of {secs.length} selected</span>
                    </td>
                  </tr>
                  {isOpen &&
                    secs.map((s) => (
                      <tr key={s.code} className={picked[s.code] ? "bg-brand-50" : ""}>
                        <td className="text-center"><input type="checkbox" checked={!!picked[s.code]} onChange={() => toggleSection(s.code)} /></td>
                        <td className="whitespace-nowrap font-mono text-xs">{s.code}</td>
                        <td>
                          <div>{s.title}</div>
                          {s.scope && <div className="text-xs text-slate-500">{s.scope}</div>}
                        </td>
                        {types.map((t) => {
                          const already = have.has(`${s.code}|${t.formaName}`);
                          return (
                            <td key={t.name} className="text-center">
                              {already ? (
                                <span title="Already on the list" className="text-xs text-green-700">✓ on list</span>
                              ) : (
                                <input
                                  type="checkbox"
                                  disabled={!picked[s.code]}
                                  checked={picked[s.code]?.includes(t.name) ?? false}
                                  onChange={() => toggleType(s.code, t.name)}
                                />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </DivisionRows>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DivisionRows({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
