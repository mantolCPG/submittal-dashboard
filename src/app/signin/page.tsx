import { redirect } from "next/navigation";
import { signIn, demoMode } from "@/auth";
import { currentUser } from "@/lib/session";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const n = (await searchParams).next ?? "/";
  // Only allow same-site paths so the link cannot send people elsewhere.
  const next = n.startsWith("/") && !n.startsWith("//") ? n : "/";
  if (await currentUser()) redirect(next);
  const entra = !!process.env.AUTH_MICROSOFT_ENTRA_ID_ID;
  const dev = demoMode;
  return (
    <div className="mx-auto mt-20 max-w-sm card p-8">
      <div className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-2xl" style={{ background: "linear-gradient(145deg, #2b95ff, #5e5ce6)", boxShadow: "0 10px 30px -10px rgb(10 132 255 / 0.7)" }}>
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /><path d="M10 14l2 2 4-4" /></svg>
      </div>
      <h1 className="text-center text-2xl font-semibold">Submittals</h1>
      <p className="mt-1 text-center text-sm text-slate-500">Sign in with your company Microsoft 365 account.</p>
      {entra && (
        <form
          className="mt-5"
          action={async () => {
            "use server";
            await signIn("microsoft-entra-id", { redirectTo: next });
          }}
        >
          <button className="btn-primary w-full py-2">Sign in with Microsoft</button>
        </form>
      )}
      {dev && (
        <form
          className="mt-6 space-y-2.5"
          action={async (fd: FormData) => {
            "use server";
            await signIn("demo", { email: fd.get("email"), role: fd.get("role"), redirectTo: next });
          }}
        >
          <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">Demo sign-in for testing. No Microsoft account needed.</div>
          <label className="label pt-1">Email</label>
          <input name="email" type="email" required className="input" placeholder="you@company.com" />
          <label className="label pt-1">Sign in as</label>
          <select name="role" className="input" defaultValue="COMPANY_ADMIN">
            <option value="COMPANY_ADMIN">Company admin (sets up lists and projects)</option>
            <option value="PROJECT_ADMIN">Project admin (manages a project)</option>
            <option value="MEMBER">Member (builds submittal packages)</option>
          </select>
          <button className="btn-primary mt-2 w-full py-2">Continue</button>
        </form>
      )}
      {!entra && !dev && (
        <p className="mt-4 text-sm text-red-700">No sign-in method is configured. Set the AUTH_MICROSOFT_ENTRA_ID_* variables.</p>
      )}
    </div>
  );
}
