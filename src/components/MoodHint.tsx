"use client";
import { conjugate, hasImperative, personsOf } from "@/lib/conj";
import { moodHint, moodSentence, type Mood } from "@/lib/moodhints";
import type { Item } from "@/lib/types";
import { Hu } from "./GuideUI";

/** The name of a tense table with a "?" that opens its hint. */
export function MoodToggle({ label, open, onClick }: { label: string; open: boolean; onClick: () => void }) {
  return (
    <button type="button" className="mood-toggle" aria-expanded={open} aria-label={`${label}: ${open ? "сховати підказку" : "коли вживати"}`} onClick={onClick}>
      {label} <span aria-hidden="true">{open ? "×" : "?"}</span>
    </button>
  );
}

const COMPARE: [Mood, string][] = [
  ["pot", "можеш, тобі можна"],
  ["imp", "зроби це (прохання, наказ)"],
  ["cond", "ти б (якби… або ввічливо)"],
];

/** When the mood is used: the situations, a sentence with this verb and the three moods side by side. */
export function MoodHint({ item, mood }: { item: Item; mood: Mood }) {
  const h = moodHint(mood);
  const s = moodSentence(item, mood);
  const compare = personsOf(item).length === 6 && hasImperative(item);
  return (
    <div className="mood-hint">
      <p>
        <b>Коли вживати.</b> {h.when}
      </p>
      <ul>
        {h.uses.map((u) => (
          <li key={u.hu}>
            <span className="muted">
              <Hu text={u.use} />
            </span>
            <br />
            <b lang="hu">{u.hu}</b> — {u.ua}
          </li>
        ))}
      </ul>
      {h.note && (
        <p>
          <Hu text={h.note} />
        </p>
      )}
      {s && (
        <p className="mood-own">
          <span className="muted">
            З дієсловом <span lang="hu">{item.hu}</span>
          </span>
          <br />
          <b lang="hu">{s.hu}</b> — {s.ua}
        </p>
      )}
      {compare && (
        <>
          <p className="muted">Порівняй, форма «ти»</p>
          <ul className="mood-compare">
            {COMPARE.map(([m, ua]) => (
              <li key={m} className={m === mood ? "on" : undefined}>
                <b lang="hu">{conjugate(item, { tense: m, def: false, person: "2sg" })}</b> — {ua}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
