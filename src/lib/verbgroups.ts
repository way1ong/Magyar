import { allItems, packs } from "./content";
import { conjugate, IRREGULAR_BASES, isConjugable, askablePersons, slotsFor, splitPrefix, type Person } from "./conj";
import { finalConsonant, infinitiveStem } from "./harmony";
import { fold } from "./guide";
import type { Item } from "./types";

/**
 * Every verb of the course in groups for the page «Усі дієслова»: by topic
 * (the course pack), by how it changes, by prefix, or as one alphabet. One
 * grouping is shown at a time; in «topic», «change» and «abc» a verb stands in
 * exactly one group. Groups are derived from the conjugation model, so a new
 * verb lands in the right place by itself.
 */
export type VerbGrouping = "topic" | "change" | "prefix" | "abc";
export const GROUPINGS: { key: VerbGrouping; label: string }[] = [
  { key: "topic", label: "За темою" },
  { key: "change", label: "Як змінюється" },
  { key: "prefix", label: "За префіксом" },
  { key: "abc", label: "За абеткою" },
];

export interface VerbGroup {
  key: string;
  title: string;
  /** What the verbs of the group have in common. */
  hint?: string;
  /** Groups with the same section stand under one heading (levels). */
  section?: string;
  verbs: Item[];
}

const byHu = (a: Item, b: Item) => a.hu.localeCompare(b.hu, "hu");
export const allVerbs: Item[] = allItems.filter(isConjugable).sort(byHu);
export const verbById = new Map(allVerbs.map((v) => [v.id, v]));

type Change = "irregular" | "ik" | "drop" | "sib" | "link" | "regular";
const CHANGES: { key: Change; title: string; hint: string }[] = [
  { key: "regular", title: "Звичайні", hint: "Основа не змінюється, закінчення просто додаються: várok, vársz, vár." },
  { key: "link", title: "Дві приголосні або -ít у кінці", hint: "Перед -sz і -nak / -nek зʼявляється голосна: mondasz, mondanak; tanítasz, tanítanak." },
  { key: "sib", title: "Основа на s, sz, z, dz", hint: "У «te» замість -sz стоїть -ol / -el / -öl: olvasol, keresel, főzöl." },
  { key: "drop", title: "Основа змінюється перед голосною", hint: "Зазвичай випадає голосна: érez → érzek, gyakorol → gyakorlok. У felnőni навпаки зʼявляється v: felnő → felnövök." },
  { key: "ik", title: "Дієслова на -ik", hint: "У «ő» закінчення -ik, у «én» зазвичай -m: lakom, lakik; dolgozom, dolgozik. У деяких ще й випадає голосна: dohányozni → dohányzom." },
  { key: "irregular", title: "Неправильні", hint: "Основа змінюється, форми треба запамʼятати: megyek, mész, megy. З префіксом змінюються так само: elmegyek." },
];

export function changeOf(item: Item): Change {
  const c = item.conj ?? {};
  if (IRREGULAR_BASES.includes(splitPrefix(item.hu)[1])) return "irregular";
  if (c.ik) return "ik";
  const stem = c.stem ?? infinitiveStem(item.hu);
  if (c.vstem && c.vstem !== stem) return "drop";
  if (["s", "sz", "z", "dz", "zs"].includes(finalConsonant(stem) ?? "")) return "sib";
  const third = conjugate(item, { tense: "pres", def: false, person: "3sg" });
  if (/^[ae]n[ae]k$/.test(conjugate(item, { tense: "pres", def: false, person: "3pl" }).slice(third.length))) return "link";
  return "regular";
}

/** What a prefix adds, in a few words. */
const PREFIX_UA: Record<string, string> = {
  meg: "завершена дія, результат", el: "геть, від місця; завершити", ki: "назовні", be: "всередину", le: "униз", fel: "угору",
  vissza: "назад", át: "через, пере-", elő: "вперед, наперед", alá: "під", félre: "убік, хибно", haza: "додому", bele: "у щось, всередину",
  újra: "знову", rá: "на щось", kölcsön: "у позику", jóvá: "схвалення", felül: "зверху, над", karban: "у доброму стані", egyet: "«одне» разом: згода",
  tönkre: "ущент", jól: "добре, досхочу", együtt: "разом", körbe: "навколо", össze: "докупи", hozzá: "до чогось",
};
/** Prefixes with fewer verbs than this share one group. */
const PREFIX_MIN = 4;

function groupBy(items: Item[], key: (v: Item) => string): Map<string, Item[]> {
  const m = new Map<string, Item[]>();
  for (const v of items) m.set(key(v), [...(m.get(key(v)) ?? []), v]);
  return m;
}

const LEVEL_UA: Record<string, string> = { A1: "Рівень A1", A2: "Рівень A2", B1: "Рівень B1", B2: "Рівень B2", C1: "Рівень C1" };

function build(kind: VerbGrouping): VerbGroup[] {
  if (kind === "topic")
    return packs
      // C1 titles also name the suffix of the pack («Наука й дослідження · дієприкметники…»).
      .map((p) => ({ key: p.id, title: p.title.split(" · ")[0], section: LEVEL_UA[p.level] ?? p.level, verbs: p.items.filter((i) => verbById.has(i.id)).sort(byHu) }))
      .filter((g) => g.verbs.length);
  if (kind === "change") {
    const m = groupBy(allVerbs, changeOf);
    return CHANGES.map((c) => ({ ...c, verbs: m.get(c.key) ?? [] }));
  }
  if (kind === "prefix") {
    const m = groupBy(allVerbs, (v) => splitPrefix(v.hu)[0]);
    const own = [...m].filter(([p, vs]) => p && vs.length >= PREFIX_MIN).sort((a, b) => b[1].length - a[1].length);
    const rare = [...m].filter(([p, vs]) => p && vs.length < PREFIX_MIN);
    const kin = [...groupBy(allVerbs, (v) => splitPrefix(v.hu)[1])].filter(([, vs]) => vs.length > 2).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "hu"));
    return [
      ...own.map(([p, verbs]) => ({ key: p, title: `${p}-`, hint: `Префікс ${p}-: ${PREFIX_UA[p]}.`, section: "Префікс", verbs })),
      { key: "rare", title: "Інші префікси", hint: `Рідші: ${rare.map(([p]) => `${p}- «${PREFIX_UA[p] ?? "…"}»`).join(", ")}.`, section: "Префікс", verbs: rare.flatMap(([, vs]) => vs).sort(byHu) },
      ...kin.map(([base, verbs]) => ({ key: `kin-${base}`, title: base, section: "Одне дієслово з різними префіксами", verbs })),
      { key: "none", title: "Без префікса", section: "Решта", verbs: m.get("") ?? [] },
    ];
  }
  return [...groupBy(allVerbs, (v) => letterOf(v.hu))].map(([l, verbs]) => ({ key: l, title: l, verbs }));
}

/** The dictionary letter: digraphs are letters of their own, a long vowel goes with the short one. */
function letterOf(hu: string): string {
  const di = hu.match(/^(sz|cs|gy|ly|ny|ty|zs)/)?.[1];
  if (di) return di[0].toUpperCase() + di.slice(1);
  const long: Record<string, string> = { á: "a", é: "e", í: "i", ó: "o", ő: "ö", ú: "u", ű: "ü" };
  return (long[hu[0]] ?? hu[0]).toUpperCase();
}

const cache = new Map<VerbGrouping, VerbGroup[]>();
export function verbGroups(kind: VerbGrouping): VerbGroup[] {
  let g = cache.get(kind);
  if (!g) cache.set(kind, (g = build(kind)));
  return g;
}

/** Other verbs on the same base: menni → elmenni, átmenni, hazamenni. */
export function kinOf(item: Item): Item[] {
  const base = splitPrefix(item.hu)[1];
  return allVerbs.filter((v) => v.id !== item.id && splitPrefix(v.hu)[1] === base);
}

/** The present in short, to show how the verb changes: olvasok, olvasol, olvas. */
export const presentShort = (item: Item) =>
  askablePersons(item, "pres", false).slice(0, 3).map((person: Person) => conjugate(item, { tense: "pres", def: false, person })).join(", ");

export interface VerbHit {
  item: Item;
  /** The conjugated form that matched, when the query is not in the infinitive or the translation. */
  form?: string;
}

let forms: Map<string, Map<string, string>> | null = null; // folded form → verb id → the form as written
/** By infinitive or translation; a conjugated form (kértem, megyek) finds its verb too. */
export function searchVerbs(q: string): VerbHit[] {
  const needle = fold(q.trim());
  if (!needle) return [];
  const cyr = /[Ѐ-ӿ]/.test(needle);
  const scored: [number, Item][] = [];
  for (const v of allVerbs) {
    const text = cyr ? v.ua.toLowerCase() : fold(v.hu);
    const s = text === needle ? 0 : text.startsWith(needle) ? 1 : new RegExp(`[\\s(;,]${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(text) ? 2 : text.includes(needle) ? 3 : -1;
    if (s >= 0) scored.push([s, v]);
  }
  const hits: VerbHit[] = scored.sort((a, b) => a[0] - b[0]).map(([, item]) => ({ item }));
  if (cyr || needle.length < 2) return hits;
  // Every form of every verb: built once, on the first Hungarian query.
  if (!forms) {
    forms = new Map();
    for (const v of allVerbs)
      for (const slot of slotsFor(v)) {
        const f = conjugate(v, slot);
        if (!f || slot.tense === "fut" && f.includes(" ")) continue;
        const k = fold(f);
        if (!forms.has(k)) forms.set(k, new Map());
        forms.get(k)!.set(v.id, f);
      }
  }
  const byForm = [...(forms.get(needle) ?? [])].filter(([id]) => !hits.some((h) => h.item.id === id && fold(h.item.hu) === needle));
  const ids = new Set(byForm.map(([id]) => id));
  return [...byForm.map(([id, form]) => ({ item: verbById.get(id)!, form })), ...hits.filter((h) => !ids.has(h.item.id))];
}
