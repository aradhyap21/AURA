"use client";

import { useEffect, useState } from "react";

const mockMode = () => process.env.NEXT_PUBLIC_API_MODE !== "http";

let starting: Promise<void> | null = null;
/** Starts the worker once per page load, however many times MockBoot mounts. */
function startWorker(): Promise<void> {
  starting ??= (async () => {
    try {
      const { worker } = await import("./browser");
      await worker.start({ onUnhandledRequest: "bypass", serviceWorker: { url: "/mockServiceWorker.js" } });
    } catch (e) {
      console.error("Mock API failed to start", e);
    }
  })();
  return starting;
}

/** Starts the MSW worker in mock mode and renders children only once it is ready. */
export function MockBoot({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(() => !mockMode());
  useEffect(() => {
    if (!mockMode()) return;
    let cancelled = false;
    void startWorker().then(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, []);
  if (!ready) return null;
  return <>{children}</>;
}
