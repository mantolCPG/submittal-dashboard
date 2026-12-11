import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppTabs } from "@/components/AppTabs";
import "./globals.css";
import { currentUser } from "@/lib/session";
import { signOut } from "@/auth";
import { NavLinks } from "@/components/NavLinks";
import { InstallApp } from "@/components/InstallApp";
import { roleLabel } from "@/lib/roles";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { APP_VERSION, BUILD, APP_ENV } from "@/lib/version";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Center Park's company hub: submittals and more",
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

function Logo() {
  return (
    <span className="grid h-7 w-7 place-items-center rounded-lg bg-black" style={{ boxShadow: "inset 0 0 0 0.5px rgb(255 255 255 / 0.25)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/house-white.png" alt="" className="h-4 w-4 object-contain" />
    </span>
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const initials = (user?.name ?? user?.email ?? "?").split(/[\s@.]/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("");
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Inside an in-app tab (iframe) the header and footer are hidden; the outer window shows them. */}
        <script dangerouslySetInnerHTML={{ __html: "if(window.self!==window.top)document.documentElement.classList.add('embedded')" }} />
      </head>
      <body>
        <header className="app-chrome glass sticky top-0 z-30" style={{ borderBottom: "0.5px solid rgb(255 255 255 / 0.08)" }}>
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-6">
            <Link href="/" className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-white">
              <Logo />
              <span>{APP_NAME}<span className="ml-1.5 hidden text-[12px] font-normal text-slate-500 sm:inline">{APP_TAGLINE}</span></span>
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
        {APP_ENV === "staging" && (
          <div className="app-chrome bg-amber-500/90 px-6 py-1 text-center text-[12px] font-semibold text-black">STAGING: preview copy for testing. Changes here do not affect the live app.</div>
        )}
        <Suspense>
          <AppTabs>
            <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
          </AppTabs>
        </Suspense>
        <footer className="app-chrome mx-auto max-w-7xl px-6 pb-8 pt-2 text-[11px] text-slate-500">
          {APP_NAME} {APP_TAGLINE} · Version {APP_VERSION}{BUILD && ` (build ${BUILD})`}{APP_ENV !== "production" && ` · ${APP_ENV}`}
        </footer>
      </body>
    </html>
  );
}
