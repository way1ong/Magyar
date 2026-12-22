"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { splitLead, type GuideExample } from "@/lib/guide";

/** Latin-script runs are Hungarian in the guide's Ukrainian text: -ok, várj, a / az. */
const LATIN = /(-?[A-Za-zÀ-ÖØ-öø-ɏ]+(?:-[A-Za-zÀ-ÖØ-öø-ɏ]+)*)/g;

/** Ukrainian text with the Hungarian words picked out, so examples stand apart from the explanation. */
export function Hu({ text }: { text: string }) {
  const parts = text.split(LATIN);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <span key={i} lang="hu" className="hu-w">
            {p}
          </span>
        ) : (
          p
        )
      )}
    </>
  );
}

export function Examples({ items }: { items: GuideExample[] }) {
  if (!items.length) return null;
  return (
    <ul className="guide-ex">
      {items.map((e) => (
        <li key={e.hu}>
          <b lang="hu">{e.hu}</b> — {e.ua}
        </li>
      ))}
    </ul>
  );
}

/** A paragraph as its first sentence (the point) and the rest (the details). */
export function Lead({ text }: { text: string }) {
  const [lead, rest] = splitLead(text);
  return (
    <>
      <p className="guide-lead">
        <Hu text={lead} />
      </p>
      {rest && (
        <p>
          <Hu text={rest} />
        </p>
      )}
    </>
  );
}

export function Chips<T extends string>({ items, value, onPick, label }: { items: { key: T; label: string }[]; value: T; onPick: (key: T) => void; label: string }) {
  return (
    <div className="chips" role="tablist" aria-label={label}>
      {items.map((it) => (
        <button key={it.key} type="button" role="tab" aria-selected={it.key === value} className={it.key === value ? "on" : undefined} onClick={() => onPick(it.key)}>
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** Columns listed in `hu` hold Hungarian forms; the others are text with Hungarian words picked out. */
export function DataTable({ head, rows, hu = [] }: { head: string[]; rows: string[][]; hu?: number[] }) {
  return (
    <div className="guide-table-wrap">
      <table className="guide-table">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} lang={hu.includes(i) && i > 0 ? "hu" : undefined}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) =>
                hu.includes(j) ? (
                  <td key={j} lang="hu">
                    {c}
                  </td>
                ) : (
                  <td key={j} style={j ? { whiteSpace: "normal" } : undefined}>
                    <Hu text={c} />
                  </td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function GuideTop({ title }: { title: string }) {
  return (
    <>
      <Link href="/guide" className="guide-back">
        ← Довідка
      </Link>
      <h1 className="title">{title}</h1>
    </>
  );
}

export function GuideBottom() {
  return (
    <Link href="/guide" className="btn ghost" style={{ marginTop: 20 }}>
      ← До змісту довідки
    </Link>
  );
}

/**
 * Open the item with id `g-<id>` (a <details> opens) and scroll to it once the
 * view has rendered. Asking twice for the same item scrolls again.
 */
export function useFocus(): (id: string) => void {
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(`g-${focus.id}`);
    if (!el) return;
    if (el instanceof HTMLDetailsElement) el.open = true;
    el.scrollIntoView({ block: "start" });
  }, [focus]);
  return useCallback((id: string) => setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 })), []);
}
