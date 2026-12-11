import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { currentUser } from "@/lib/session";
import { signOut } from "@/auth";
import { NavLinks } from "@/components/NavLinks";
import { InstallApp } from "@/components/InstallApp";
import { roleLabel } from "@/lib/roles";

export const metadata: Metadata = {
  title: "Submittals",
  description: "Build submittal packages and Forma import files",
  appleWebApp: { capable: true, title: "Submittals", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

function Logo() {
  return (
    <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: "linear-gradient(145deg, #2b95ff, #5e5ce6)" }}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M7 3h7l5 5v13H7z" />
        <path d="M14 3v5h5" />
        <path d="M10 14l2 2 4-4" />
      </svg>
    </span>
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const initials = (user?.name ?? user?.email ?? "?").split(/[\s@.]/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("");
  return (
    <html lang="en">
      <body>
        <header className="glass sticky top-0 z-30" style={{ borderBottom: "0.5px solid rgb(255 255 255 / 0.08)" }}>
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-6">
            <Link href="/" className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-white">
              <Logo />
              Submittals
            </Link>
            {user && <NavLinks admin={user.isCompanyAdmin} />}
            <div className="ml-auto flex items-center gap-3 text-sm">
              <InstallApp />
              {user && (
                <>
                  <div className="hidden text-right sm:block">
                    <div className="text-[13px] font-medium text-slate-800">{user.name ?? user.email}</div>
                    <div className="text-[11px] text-slate-500">{roleLabel(user.role)}</div>
                  </div>
                  <span className="grid h-8 w-8 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: "linear-gradient(145deg, #3a3a3c, #2c2c2e)", boxShadow: "inset 0 0 0 0.5px rgb(255 255 255 / 0.2)" }}>
                    {initials}
                  </span>
                  <form
                    action={async () => {
                      "use server";
                      await signOut({ redirectTo: "/signin" });
                    }}
                  >
                    <button className="btn">Sign out</button>
                  </form>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
