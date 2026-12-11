"use client";
// A submit button that asks for confirmation in-page (no browser dialog) before submitting its form.
import { useState } from "react";

export function ConfirmButton({ label, confirmLabel = "Confirm", className = "btn-danger" }: { label: string; confirmLabel?: string; className?: string }) {
  const [armed, setArmed] = useState(false);
  if (!armed)
    return (
      <button type="button" className={className} onClick={() => setArmed(true)}>
        {label}
      </button>
    );
  return (
    <span className="inline-flex gap-1">
      <button type="submit" className="btn-danger bg-red-50">{confirmLabel}</button>
      <button type="button" className="btn-danger text-slate-500" onClick={() => setArmed(false)}>Cancel</button>
    </span>
  );
}
