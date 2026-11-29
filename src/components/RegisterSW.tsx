"use client";
import { useEffect } from "react";
import { keepData, offlineStatus } from "@/lib/offline";

/** How often a resumed app looks for a new deploy. */
const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * Registers the offline service worker in production only. The worker lives
 * next to the app (/sw.js, or /Magyar/sw.js on GitHub Pages), so its scope
 * is the app itself. On start it also asks the browser to keep the app's data
 * and lets the worker download any file it is missing. An installed app is
 * often resumed rather than reloaded, and a resume doesn't look for a new
 * deploy, so that is checked whenever the app comes back to the screen.
 */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    let reg: ServiceWorkerRegistration | undefined;
    let checked = Date.now();
    navigator.serviceWorker
      .register(`${base}/sw.js`)
      .then((r) => {
        reg = r;
        return navigator.serviceWorker.ready;
      })
      .then(() => {
        if (navigator.onLine) offlineStatus(true);
      })
      .catch(() => {});
    keepData();
    const onShow = () => {
      if (document.visibilityState !== "visible" || !reg || Date.now() - checked < CHECK_EVERY_MS) return;
      checked = Date.now();
      reg.update().catch(() => {});
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, []);
  return null;
}
