/**
 * Offline readiness, shown in «Ще» (src/components/OfflineCard.tsx): asks the
 * service worker (public/sw.js) how much of the app it has saved, looks for a
 * new deploy, and asks the browser to keep the app's data (the offline copy and
 * the progress in IndexedDB) when the phone runs low on space.
 */
export type OfflineState = "unsupported" | "none" | "old" | "installing" | "partial" | "ready";

export interface OfflineStatus {
  state: OfflineState;
  build?: string;
  /** Files the worker keeps for offline use, and how many of them are missing. */
  total?: number;
  missing?: number;
  /** False on the laptop server: only the main pages and visited ones are kept. */
  full?: boolean;
}

interface WorkerAnswer {
  build: string;
  total: number;
  missing: number;
  full: boolean;
}

const ASK_MS = 4000;
const REPAIR_MS = 60_000;

function ask(sw: ServiceWorker, msg: object, ms: number): Promise<WorkerAnswer | null> {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    const timer = setTimeout(() => resolve(null), ms);
    ch.port1.onmessage = (e) => {
      clearTimeout(timer);
      resolve(e.data as WorkerAnswer);
    };
    sw.postMessage(msg, [ch.port2]);
  });
}

/** With `repair`, the worker first downloads the files it is missing (needs a network). */
export async function offlineStatus(repair = false): Promise<OfflineStatus> {
  try {
    if (!("serviceWorker" in navigator)) return { state: "unsupported" };
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return { state: "none" };
    if (reg.installing || reg.waiting) return { state: "installing" };
    if (!reg.active) return { state: "none" };
    const a = await ask(reg.active, { type: "status", repair }, repair ? REPAIR_MS : ASK_MS);
    // A worker from before v2.4 doesn't answer: the new one replaces it on the next online start.
    if (!a) return { state: "old" };
    return { state: a.missing ? "partial" : "ready", build: a.build, total: a.total, missing: a.missing, full: a.full };
  } catch {
    return { state: "unsupported" };
  }
}

/** Looks for a new deploy now. True = a new version is downloading. Throws offline. */
export async function checkForUpdate(): Promise<boolean> {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) return false;
  await reg.update();
  return !!(reg.installing || reg.waiting);
}

/** Whether the browser keeps the app's data even when space runs low; undefined = can't tell. */
export async function dataKept(): Promise<boolean | undefined> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : undefined;
  } catch {
    return undefined;
  }
}

/** Asks for that once per start; Chrome decides by itself (an installed app usually gets it) without a prompt. */
export async function keepData(): Promise<boolean | undefined> {
  try {
    if (!navigator.storage?.persist) return undefined;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return undefined;
  }
}
