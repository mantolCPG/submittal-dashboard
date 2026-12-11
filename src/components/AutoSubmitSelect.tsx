"use client";

/** A select that saves as soon as it changes. */
export function AutoSubmitSelect({ action, name, defaultValue, options }: { action: (fd: FormData) => Promise<void>; name: string; defaultValue: string; options: { value: string; label: string }[] }) {
  return (
    <form action={action}>
      <select name={name} defaultValue={defaultValue} className="input py-1 text-[13px]" onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </form>
  );
}
