"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function BuildForm({ projectId, submittalId, defaultVendor }: { projectId: string; submittalId: string; defaultVendor: string }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [vendor, setVendor] = useState(defaultVendor);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const add = (list: FileList | null) => list && setFiles((f) => [...f, ...Array.from(list)]);
  const move = (i: number, d: number) =>
    setFiles((f) => {
      const n = [...f];
      const j = i + d;
      if (j < 0 || j >= n.length) return n;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const submit = async () => {
    setBusy(true);
    setError("");
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    fd.append("vendor", vendor);
    fd.append("remarks", remarks);
    const res = await fetch(`/api/projects/${projectId}/submittals/${submittalId}/packages`, { method: "POST", body: fd });
    const json = await res.json().catch(() => ({ error: "Unexpected server response." }));
    if (!res.ok) {
      setError(json.error ?? "Could not build the package.");
      setBusy(false);
      return;
    }
    router.push(`/projects/${projectId}/library/${json.packageId}`);
  };

  return (
    <div className="mt-5 space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        onClick={() => input.current?.click()}
        className={`cursor-pointer rounded-lg border-2 border-dashed p-8 text-center text-sm ${drag ? "border-brand-600 bg-brand-50" : "border-slate-300 text-slate-500"}`}
      >
        Drop the vendor&apos;s files here, or click to choose. PDF, Word, Excel, PowerPoint, PNG and JPG.
        <input ref={input} type="file" multiple className="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx,.xlsm,.ppt,.pptx,.rtf,.txt,.png,.jpg,.jpeg" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </div>
      {files.length > 0 && (
        <ol className="divide-y divide-slate-100 rounded border border-slate-200 text-sm">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-2 px-3 py-1.5">
              <span className="w-5 text-slate-400">{i + 1}.</span>
              <span className="flex-1 truncate">{f.name}</span>
              <span className="text-xs text-slate-400">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
              <button className="btn-danger text-slate-600" onClick={() => move(i, -1)} aria-label="Move up">↑</button>
              <button className="btn-danger text-slate-600" onClick={() => move(i, 1)} aria-label="Move down">↓</button>
              <button className="btn-danger" onClick={() => setFiles((x) => x.filter((_, k) => k !== i))}>Remove</button>
            </li>
          ))}
        </ol>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">Vendor / subcontractor</label><input className="input" value={vendor} onChange={(e) => setVendor(e.target.value)} /></div>
        <div className="sm:col-span-2"><label className="label">Remarks for the cover page</label><textarea className="input" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>
      </div>
      <button className="btn-primary" disabled={!files.length || busy} onClick={submit}>
        {busy ? "Building package… (converting, comparing and merging)" : "Build package"}
      </button>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
