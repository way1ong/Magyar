"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { checkForUpdate, dataKept, offlineStatus, type OfflineStatus } from "@/lib/offline";

const POLL_MS = 1500;
// The worker runs only in production builds; the single-file preview has none.
const SHOW = process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_MAGYAR_PREVIEW !== "1";

type Note = "" | "found" | "latest" | "offline";

/** «Ще» → «Без інтернету»: whether the whole app is saved on the phone, and a check for a new version. */
export function OfflineCard() {
  return SHOW ? <OfflineCardBody /> : null;
}

function statusLine(s: OfflineStatus | null, online: boolean): string {
  if (!s) return "Перевіряю…";
  switch (s.state) {
    case "ready":
      return s.full
        ? "✓ Увесь застосунок збережено на телефоні: він працює без інтернету."
        : "✓ Без інтернету працюють головні сторінки й ті, що вже відкривались.";
    case "partial": {
      const saved = (s.total ?? 0) - (s.missing ?? 0);
      return `Збережено ${saved} з ${s.total} файлів. ${online ? "Докачую решту…" : "Решта докачається, коли буде інтернет."}`;
    }
    case "installing":
      return "Завантажую нову версію… Не закривай застосунок, доки тут не зʼявиться ✓.";
    case "old":
    case "none":
      return "Версію для роботи без інтернету ще не встановлено. З інтернетом вона завантажиться сама: не закривай застосунок, доки тут не зʼявиться ✓.";
    default:
      return "Цей браузер не вміє працювати без інтернету.";
  }
}

function OfflineCardBody() {
  const [status, setStatus] = useState<OfflineStatus | null>(null);
  const [kept, setKept] = useState<boolean | undefined>(undefined);
  const [online, setOnline] = useState(true);
  const [note, setNote] = useState<Note>("");
  const [busy, setBusy] = useState(false);
  const [swapped, setSwapped] = useState(false);
  const alive = useRef(true);
  const timer = useRef<number | undefined>(undefined);

  // Reads the status; missing files are downloaded again once, and an update in progress is followed until it ends.
  const watch = useCallback(async (repair: boolean) => {
    window.clearTimeout(timer.current);
    let s = await offlineStatus(false);
    if (s.state === "partial" && repair && navigator.onLine) {
      if (!alive.current) return;
      setStatus(s);
      s = await offlineStatus(true);
    }
    if (!alive.current) return;
    setStatus(s);
    if (s.state === "installing" || s.state === "old" || s.state === "none") {
      timer.current = window.setTimeout(() => watch(true), POLL_MS);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    setOnline(navigator.onLine);
    watch(true);
    dataKept().then((k) => alive.current && setKept(k));
    const onNet = () => setOnline(navigator.onLine);
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    // A new worker took over while this page runs the old version: offer a restart.
    const sw = "serviceWorker" in navigator ? navigator.serviceWorker : undefined;
    const hadController = !!sw?.controller;
    const onSwap = () => {
      if (hadController) setSwapped(true);
      watch(false);
    };
    sw?.addEventListener("controllerchange", onSwap);
    return () => {
      alive.current = false;
      window.clearTimeout(timer.current);
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
      sw?.removeEventListener("controllerchange", onSwap);
    };
  }, [watch]);

  const update = async () => {
    setBusy(true);
    setNote("");
    try {
      const found = await checkForUpdate();
      if (!alive.current) return;
      setNote(found ? "found" : "latest");
      watch(true);
    } catch {
      if (alive.current) setNote("offline");
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const noteText =
    note === "found"
      ? status?.state === "ready"
        ? "Нову версію завантажено."
        : "Є нова версія, завантажую…"
      : note === "latest"
        ? "Стоїть найновіша версія."
        : note === "offline"
          ? "Немає інтернету, перевірити не вдалося."
          : "";
  const details = [
    status?.build && `Версія збірки ${status.build}.`,
    kept === true && "Браузер не стиратиме дані застосунку, навіть коли на телефоні мало місця.",
    kept === false && "Якщо на телефоні забракне місця, браузер може стерти дані застосунку, тож роби копію прогресу.",
  ].filter(Boolean);

  return (
    <>
      <h2 style={{ fontSize: 18, marginTop: 28 }}>Без інтернету</h2>
      <div className="card">
        <p style={{ margin: 0 }}>{statusLine(status, online)}</p>
        {details.length > 0 && (
          <p className="muted" style={{ fontSize: 14, margin: "8px 0 0" }}>
            {details.join(" ")}
          </p>
        )}
      </div>
      <button className="btn" onClick={update} disabled={busy} style={{ marginBottom: 10 }}>
        🔄 {busy ? "Перевіряю…" : "Перевірити оновлення"}
      </button>
      {noteText && (
        <p className="muted" style={{ fontSize: 14, marginTop: 0 }}>
          {noteText}
        </p>
      )}
      {swapped && (
        <button className="btn primary" onClick={() => location.reload()} style={{ marginBottom: 10 }}>
          Перезапустити з новою версією
        </button>
      )}
    </>
  );
}
