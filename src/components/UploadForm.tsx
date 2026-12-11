"use client";
import { useActionState } from "react";

type State = { ok?: string; error?: string } | null;

export function UploadForm({
  action,
  accept = ".xlsx,.csv",
  modes = true,
  button = "Upload",
  children,
}: {
  action: (prev: State, fd: FormData) => Promise<State>;
  accept?: string;
  modes?: boolean;
  button?: string;
  children?: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="space-y-2">
      <input type="file" name="file" accept={accept} required className="file-input block w-full text-sm text-slate-600" />
      {modes && (
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-1"><input type="radio" name="mode" value="append" defaultChecked /> Add to the list</label>
          <label className="flex items-center gap-1"><input type="radio" name="mode" value="replace" /> Replace the list</label>
        </div>
      )}
      {children}
      <button className="btn-primary" disabled={pending}>{pending ? "Uploading…" : button}</button>
      {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
    </form>
  );
}
