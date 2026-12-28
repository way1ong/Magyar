"use client";
import { useMemo } from "react";
import { allItems, allPatterns, patternShort } from "@/lib/content";
import { conjugate, isConjugable, PRONOUN, slotsFor, tenseLabel } from "@/lib/conj";
import { suffixNote } from "@/lib/suffixnotes";
import {
  conjCards, fold, irregular, IRREGULAR_VERBS, MODEL_VERBS, specifics, suffixGroupOf, TABLE_CHIPS, termId, terms,
  VERB_VIEWS, verbItem, verbViewTitle, type GuideTarget,
} from "@/lib/guide";
import type { Item } from "@/lib/types";
import { grammarSections } from "./GrammarTables";

/**
 * Search over the whole reference, accent-insensitive (haz → ház, mesz → mész):
 * section titles first, then text, grouped by section. A form of an irregular
 * or model verb (mész, egyél, voltam) leads to that verb; a verb of the course
 * leads to all its forms. The index is built on the first query.
 */

type Group = "forms" | "verbs" | "tables" | "suffixes" | "specifics" | "terms" | "course";
const GROUPS: [Group, string][] = [
  ["forms", "Форма дієслова"],
  ["verbs", "Дієслова"],
  ["tables", "Таблиці"],
  ["suffixes", "Суфікси"],
  ["specifics", "Чим угорська не схожа на українську"],
  ["terms", "Словник термінів"],
  ["course", "Дієслова з курсу: усі форми"],
];
const PER_GROUP = 6;

export interface Hit {
  label: string;
  sub?: string;
  snippet?: [string, string, string];
  target: GuideTarget;
  /** What «Останні» on the hub calls it. */
  recent: string;
}
interface Entry extends Hit {
  group: Group;
  text: string;
  flabel: string;
  ftext: string;
}

let index: { entries: Entry[]; forms: Map<string, Hit[]>; course: { it: Item; hu: string; ua: string }[] } | null = null;

function build() {
  const entries: Entry[] = [];
  const add = (group: Group, label: string, text: string, target: GuideTarget, recent = label, sub?: string) =>
    entries.push({ group, label, sub, text, flabel: fold(label), ftext: fold(text), target, recent });
  const V = "/guide/verbs";

  for (const v of VERB_VIEWS) add("verbs", v.title, "", { href: V, view: v.key }, v.title);
  for (const c of conjCards) add("verbs", c.title, [c.lead, ...(c.points ?? []), ...(c.table?.rows.flat() ?? [])].join(" · "), { href: V, view: c.view, item: c.id }, c.title, verbViewTitle(c.view));
  // The family text goes with its first verb only, so one match is not listed four times.
  for (const fam of irregular.families)
    fam.verbs.forEach((hu, i) =>
      add("verbs", `${hu} — ${verbItem(hu).ua}`, [irregular.tips[hu] ?? "", i ? "" : fam.text].join(" · "), { href: V, view: "irregular", item: hu }, hu, "Неправильні дієслова")
    );
  for (const [hu, note] of MODEL_VERBS) add("verbs", `${hu} — ${verbItem(hu).ua}`, note, { href: V, view: "any", item: hu }, hu, `Зразок: ${note}`);

  for (const s of grammarSections()) add("tables", s.title, s.text, { href: "/guide/tables", view: s.key }, TABLE_CHIPS[s.key] ?? s.title);

  for (const p of allPatterns) {
    const note = suffixNote(p.id);
    const text = [p.meaning, ...(note?.text ?? []), ...(note?.persons ?? []).flatMap(([hu, ua]) => [hu.replace("|", ""), ua]), ...(note?.examples ?? []).flatMap((e) => [e.hu, e.ua]), ...p.examples.flatMap((e) => [e.result, e.ua])].join(" · ");
    add("suffixes", `${p.name} — ${patternShort(p)}`, text, { href: "/guide/suffixes", view: suffixGroupOf(p.id), item: p.id }, p.name);
  }
  for (const s of specifics) add("specifics", s.title, [s.text, ...s.examples.flatMap((e) => [e.hu, e.ua])].join(" · "), { href: "/guide/specifics", item: s.id });
  for (const t of terms) add("terms", t.term, [t.def, ...t.examples.flatMap((e) => [e.hu, e.ua]), t.diff ?? ""].join(" · "), { href: "/guide/terms", item: termId(t) });

  // Every single-word form of the irregular and model verbs → that verb.
  const forms = new Map<string, Hit[]>();
  const shown = [...IRREGULAR_VERBS.map((hu) => [hu, "irregular"]), ...MODEL_VERBS.map(([hu]) => [hu, "any"])];
  for (const [hu, view] of shown) {
    const it = verbItem(hu);
    const slots = new Map<string, string[]>();
    for (const s of slotsFor(it)) {
      const form = conjugate(it, s);
      if (!form || form.includes(" ")) continue;
      const label = `${PRONOUN[s.person]}, ${tenseLabel(s.tense)}${s.def ? ", означена" : ""}`;
      slots.set(form, [...(slots.get(form) ?? []), label]);
    }
    for (const [form, labels] of slots) {
      const k = fold(form);
      forms.set(k, [...(forms.get(k) ?? []), { label: `${form} — ${hu}`, sub: labels.join("; "), target: { href: V, view, item: hu }, recent: hu }]);
    }
  }

  const taken = new Set(shown.map(([hu]) => hu));
  const course = allItems.filter((it) => isConjugable(it) && !taken.has(it.hu)).map((it) => ({ it, hu: fold(it.hu), ua: it.ua.toLowerCase() }));
  return { entries, forms, course };
}

function snippet(text: string, ftext: string, needle: string): [string, string, string] | undefined {
  const i = ftext.indexOf(needle);
  if (i < 0) return undefined;
  const a = Math.max(0, i - 32);
  const b = Math.min(text.length, i + needle.length + 48);
  return [(a > 0 ? "…" : "") + text.slice(a, i), text.slice(i, i + needle.length), text.slice(i + needle.length, b) + (b < text.length ? "…" : "")];
}

export function searchGuide(q: string): { group: Group; title: string; hits: Hit[]; more: number }[] {
  const needle = fold(q.trim());
  if (needle.length < 2) return [];
  index ??= build();
  const scored: [Group, number, Hit][] = [];
  for (const h of index.forms.get(needle) ?? []) scored.push(["forms", 0, h]);
  for (const e of index.entries) {
    const s = e.flabel.startsWith(needle) ? 0 : e.flabel.includes(needle) ? 1 : e.ftext.includes(needle) ? 2 : -1;
    if (s < 0) continue;
    scored.push([e.group, s * 1000 + e.label.length, { label: e.label, sub: e.sub, snippet: s === 2 ? snippet(e.text, e.ftext, needle) : undefined, target: e.target, recent: e.recent }]);
  }
  const cyr = /[Ѐ-ӿ]/.test(needle);
  for (const { it, hu, ua } of index.course) {
    const s = cyr ? (ua.startsWith(needle) ? 1 : ua.includes(needle) ? 2 : -1) : hu === needle ? 0 : hu.startsWith(needle) ? 1 : -1;
    if (s < 0) continue;
    scored.push(["course", s * 1000 + it.hu.length, { label: `${it.hu} — ${it.ua}`, target: { href: "/guide/all-verbs", item: it.hu }, recent: it.hu }]);
  }
  // Groups in their fixed order, but a group whose title matched comes before groups that matched only in text.
  return GROUPS.flatMap(([group, title], order) => {
    const own = scored.filter(([g]) => g === group).sort((a, b) => a[1] - b[1]);
    if (!own.length) return [];
    const best = Math.floor(own[0][1] / 1000) * 10 + order;
    return [{ group, title, best, hits: own.slice(0, PER_GROUP).map(([, , h]) => h), more: Math.max(0, own.length - PER_GROUP) }];
  })
    .sort((a, b) => a.best - b.best)
    .map(({ best: _best, ...g }) => g);
}

export function GuideResults({ query, onGo }: { query: string; onGo: (hit: Hit) => void }) {
  const groups = useMemo(() => searchGuide(query), [query]);
  if (fold(query.trim()).length < 2) return <p className="muted">Ще хоча б одна літера…</p>;
  if (!groups.length)
    return <p className="muted">Нічого не знайдено. Можна писати без довгих голосних: haz, mesz, -bol.</p>;
  return (
    <div className="guide-results">
      {groups.map((g) => (
        <section key={g.group}>
          <h2 className="guide-h2">{g.title}</h2>
          {g.hits.map((h, i) => (
            <button key={i} type="button" className="guide-hit" onClick={() => onGo(h)}>
              <b>{h.label}</b>
              {h.sub && <small className="muted">{h.sub}</small>}
              {h.snippet && (
                <span className="snip">
                  {h.snippet[0]}
                  <mark>{h.snippet[1]}</mark>
                  {h.snippet[2]}
                </span>
              )}
            </button>
          ))}
          {g.more > 0 && <p className="muted guide-more">і ще {g.more}: уточніть запит</p>}
        </section>
      ))}
    </div>
  );
}
