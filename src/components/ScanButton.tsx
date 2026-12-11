"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

/** Opens the phone camera inside the app, reads a package QR code and goes to that package. */
export function ScanButton({ className = "btn" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const go = (text: string) => {
      // Accept our own links (any host, /p/<code>) or a bare package ID typed into a QR.
      const m = text.match(/\/p\/([^/?#\s]+)/) ?? text.trim().match(/^(CPG-[A-Z0-9-]+)$/i);
      if (!m) { setError("That QR code isn't a submittal package."); return false; }
      stopped = true;
      window.location.href = `/p/${m[1]}`;
      return true;
    };
    const tick = () => {
      if (stopped) return;
      const v = video.current, c = canvas.current;
      if (v && c && v.readyState >= 2) {
        const w = v.videoWidth, h = v.videoHeight;
        c.width = w; c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(v, 0, 0, w, h);
        const hit = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
        if (hit?.data && go(hit.data)) return;
      }
      raf = requestAnimationFrame(tick);
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play();
        }
        raf = requestAnimationFrame(tick);
      } catch {
        setError("Camera not available. Allow camera access for this app in Settings, or use your phone's camera app to scan.");
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open]);

  return (
    <>
      <button type="button" className={`${className} inline-flex items-center gap-2`} onClick={() => { setError(""); setOpen(true); }}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" />
        </svg>
        Scan QR
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-6" onClick={() => setOpen(false)}>
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <video ref={video} playsInline muted className="aspect-[3/4] w-full bg-black object-cover" />
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="h-56 w-56 rounded-3xl" style={{ boxShadow: "0 0 0 2px rgb(255 255 255 / 0.85), 0 0 0 4000px rgb(0 0 0 / 0.35)" }} />
            </div>
            <canvas ref={canvas} className="hidden" />
          </div>
          <p className="mt-4 max-w-md text-center text-sm text-slate-300">{error || "Point the camera at the QR code on a submittal cover."}</p>
          <button className="btn mt-4" onClick={() => setOpen(false)}>Cancel</button>
        </div>
      )}
    </>
  );
}
