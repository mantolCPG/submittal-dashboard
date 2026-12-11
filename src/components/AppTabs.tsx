"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * In-app tabs. Ctrl/Cmd+click (or middle-click) on a ParkHub link opens it in a new tab inside the app
 * instead of a browser tab, so people can keep several pages open without leaving ParkHub.
 * Extra tabs are same-origin iframes kept alive in the background; the app chrome is hidden inside them.
 */
type Tab = { id: string; url: string; title: string };
const KEY = "parkhub.tabs";
const MAX_TABS = 10;

const isEmbedded = () => typeof window !== "undefined" && window.self !== window.top;

/** Returns an in-app path for a click on a link, or null if it is not one we should take over. */
function internalHref(e: MouseEvent): string | null {
  const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || a.target === "_blank" || a.hasAttribute("download")) return null;
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/signin")) return null;
  return url.pathname + url.search + url.hash;
}

const wantsNewTab = (e: MouseEvent) => (e.type === "click" && (e.ctrlKey || e.metaKey)) || (e.type === "auxclick" && e.button === 1);

export function AppTabs({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const [embedded, setEmbedded] = useState(false);
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState("main");
  const [mainTitle, setMainTitle] = useState("");
  const frames = useRef<Record<string, HTMLIFrameElement | null>>({});

  useEffect(() => setEmbedded(isEmbedded()), []);

  // Restore tabs for this window.
  useEffect(() => {
    if (isEmbedded()) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
      if (saved?.tabs) { setTabs(saved.tabs); setActive(saved.active ?? "main"); }
    } catch {}
  }, []);
  useEffect(() => {
    if (!isEmbedded()) sessionStorage.setItem(KEY, JSON.stringify({ tabs, active }));
  }, [tabs, active]);

  // Report this page's title and address: to the parent window when inside a tab, to the "main" label otherwise.
  useEffect(() => {
    const t = setTimeout(() => {
      const raw = document.title.replace(/ · ParkHub$/, "");
      // Pages without their own title use their main heading, so each tab is easy to tell apart.
      const h = (document.querySelector("main h1, main h2") as HTMLElement | null)?.innerText?.trim();
      const title = raw !== "ParkHub" ? raw : window.location.pathname === "/" ? "Home" : (h || "Page").slice(0, 40);
      const url = window.location.pathname + window.location.search;
      if (isEmbedded()) window.parent.postMessage({ type: "parkhub:tab-info", title, url }, window.location.origin);
      else setMainTitle(title);
    }, 50);
    return () => clearTimeout(t);
  }, [pathname, search]);

  // Take over Ctrl/Cmd+click and middle-click on in-app links.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!wantsNewTab(e)) return;
      const href = internalHref(e);
      if (!href) return;
      e.preventDefault();
      e.stopPropagation();
      if (isEmbedded()) window.parent.postMessage({ type: "parkhub:open-tab", url: href }, window.location.origin);
      else openTab(href);
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
    };
  });

  // Messages from tabs.
  useEffect(() => {
    if (isEmbedded()) return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !e.data?.type) return;
      if (e.data.type === "parkhub:open-tab") openTab(String(e.data.url));
      if (e.data.type === "parkhub:tab-info") {
        const id = Object.entries(frames.current).find(([, f]) => f?.contentWindow === e.source)?.[0];
        if (id) setTabs((ts) => ts.map((t) => (t.id === id ? { ...t, title: String(e.data.title), url: String(e.data.url) } : t)));
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  });

  function openTab(url: string) {
    const id = Math.random().toString(36).slice(2, 9);
    setTabs((ts) => (ts.length >= MAX_TABS ? ts : [...ts, { id, url, title: "Loading..." }]));
    setActive(id);
  }
  function closeTab(id: string) {
    setTabs((ts) => {
      const i = ts.findIndex((t) => t.id === id);
      const next = ts.filter((t) => t.id !== id);
      if (active === id) setActive(next[i - 1]?.id ?? next[i]?.id ?? "main");
      return next;
    });
  }

  if (embedded) return <>{children}</>;

  const tabBtn = (id: string, title: string, closable: boolean) => (
    <div
      key={id}
      className={`group flex max-w-56 shrink-0 items-center gap-1.5 rounded-t-lg px-3 py-1.5 text-[12px] ${active === id ? "bg-white/10 text-white" : "text-slate-500 hover:bg-white/5 hover:text-slate-800"}`}
    >
      <button type="button" className="truncate" onClick={() => setActive(id)} title={title}>{title || "Page"}</button>
      {closable && (
        <button type="button" aria-label={`Close ${title}`} className="rounded px-1 text-slate-500 opacity-60 hover:bg-white/10 hover:text-white group-hover:opacity-100" onClick={() => closeTab(id)}>×</button>
      )}
    </div>
  );

  return (
    <>
      {tabs.length > 0 && (
        <div className="glass sticky top-14 z-20 border-b border-white/8">
          <div className="mx-auto flex max-w-7xl items-end gap-1 overflow-x-auto px-6 pt-1.5">
            {tabBtn("main", mainTitle, false)}
            {tabs.map((t) => tabBtn(t.id, t.title, true))}
            <span className="ml-auto hidden shrink-0 pb-1.5 text-[11px] text-slate-500 lg:block">Ctrl+click a link to open it in a new tab</span>
          </div>
        </div>
      )}
      <div className={active === "main" ? "" : "hidden"}>{children}</div>
      {tabs.map((t) => (
        <iframe
          key={t.id}
          ref={(el) => { frames.current[t.id] = el; }}
          src={t.url}
          title={t.title}
          className={active === t.id ? "block h-[calc(100vh-6.5rem)] w-full border-0" : "hidden"}
        />
      ))}
    </>
  );
}
