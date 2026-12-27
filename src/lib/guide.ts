import guide from "@content/guide.json";
import { stripAccents } from "./dictation";
import { stemByHu } from "./content";
import type { Item } from "./types";

/**
 * Data and navigation for the reference (Довідка): a hub with search and
 * shortcuts, and one page per section. A search result or a shortcut hands
 * its target (page, view, item) to the section page through sessionStorage;
 * each page remembers its last view in localStorage, and the hub lists the
 * last places opened. Storage is read in effects only (prerender, React #418).
 */

export const fold = (s: string) => stripAccents(s.toLowerCase());

export interface GuideExample {
  hu: string;
  ua: string;
}
export interface Specific {
  id: string;
  title: string;
  text: string;
  examples: GuideExample[];
}
export interface Term {
  term: string;
  def: string;
  examples: GuideExample[];
  diff?: string;
}
export type VerbView = "basics" | "pres" | "past" | "fut" | "pot" | "imp" | "cond" | "irregular" | "any";
export interface ConjCard {
  id: string;
  view: VerbView;
  title: string;
  lead: string;
  points?: string[];
  table?: { head: string[]; rows: string[][] };
}
export interface IrregularFamily {
  title: string;
  verbs: string[];
  text: string;
}

export const specifics = guide.specifics as Specific[];
export const terms = guide.terms as Term[];
export const conjCards = guide.conjugation as ConjCard[];
/** A term's anchor id (terms have no id of their own). */
export const termId = (t: Term) => t.term.replace(/\s+/g, "-");
export const irregular = guide.irregular as { intro: string; families: IrregularFamily[]; tips: Record<string, string> };

export const VERB_VIEWS: { key: VerbView; chip: string; title: string }[] = [
  { key: "basics", chip: "Основи", title: "Основи дієвідміни" },
  { key: "pres", chip: "Теперішній", title: "Теперішній час" },
  { key: "past", chip: "Минулий", title: "Минулий час" },
  { key: "fut", chip: "Майбутній", title: "Майбутній час" },
  { key: "pot", chip: "Може: -hat", title: "Можливість -hat / -het" },
  { key: "imp", chip: "Наказовий", title: "Наказовий спосіб" },
  { key: "cond", chip: "Умовний", title: "Умовний спосіб" },
  { key: "irregular", chip: "Неправильні", title: "Неправильні дієслова" },
  { key: "any", chip: "Будь-яке дієслово", title: "Зразки й будь-яке дієслово" },
];
export const verbViewTitle = (v: string) => VERB_VIEWS.find((x) => x.key === v)?.title ?? "";

/** Short chip labels for the grammar tables (components/GrammarTables.tsx keys). */
export const TABLE_CHIPS: Record<string, string> = {
  alphabet: "Алфавіт",
  cases: "Відмінки",
  possessive: "Присвійні",
  pronouns: "Займенники",
  demonstratives: "ez / az",
  numbers: "Числівники",
  questions: "Питальні слова",
  postpositions: "Післяйменники",
  comparison: "Порівняння",
  time: "Час і дати",
};

/** Suffix groups for the suffix page; a pattern missing here lands in «Інші». */
export const SUFFIX_GROUPS: { key: string; chip: string; title: string; ids: string[] }[] = [
  { key: "local", chip: "Місце", title: "Девʼять суфіксів місця: де? куди? звідки?", ids: ["suf-inessive", "suf-illative", "suf-elative", "suf-superessive", "suf-sublative", "suf-delative", "suf-adessive", "suf-allative", "suf-ablative"] },
  { key: "cases", chip: "Інші відмінки", title: "Обʼєкт, кому, з чим, до якої межі, коли, як", ids: ["suf-accusative", "suf-dative", "suf-instrumental", "suf-causal", "suf-terminative", "suf-temporal", "suf-essive-formal", "suf-language", "suf-distributive", "suf-sociative"] },
  { key: "poss", chip: "Множина й присвійні", title: "Множина й «мій, твій, його»", ids: ["suf-plural", "suf-poss1", "suf-poss2", "suf-poss3"] },
  { key: "noun", chip: "Від іменників", title: "Нові слова від іменників: який, без чого, родина, міра", ids: ["suf-adjectival-i", "suf-adjectival-s", "suf-privative", "suf-attributive", "suf-beli", "suf-family", "suf-quantity", "suf-like", "suf-capable", "suf-free", "suf-respect", "suf-contra", "suf-flavour", "suf-sick", "suf-line", "suf-friendly", "suf-collective"] },
  { key: "adj", chip: "Від прикметників", title: "Порівняння, -ість, прислівник, дієслово від прикметника", ids: ["suf-comparative", "suf-abstract", "suf-adverbial", "suf-factitive"] },
  { key: "num", chip: "Від числівників", title: "Від числівників і займенників: скільки разів, котрий, яких видів", ids: ["suf-multiplicative", "suf-ordinal", "suf-kind", "suf-rooms", "suf-fold", "suf-manner"] },
  { key: "verb", chip: "Від дієслів", title: "Від дієслів: дія як іменник, може, дієприкметники, каузатив", ids: ["suf-nominal", "suf-potential", "suf-potadj", "suf-negpot", "suf-gerundive", "suf-prone", "suf-partpres", "suf-partpast", "suf-advpart", "suf-causative"] },
];
export const suffixGroupOf = (patternId: string) => SUFFIX_GROUPS.find((g) => g.ids.includes(patternId))?.key ?? "other";

/** Model verbs, one per stem type, with what each one shows. */
export const MODEL_VERBS: [string, string][] = [
  ["várni", "звичайна задня основа: várok, várja"],
  ["látni", "особливе: láttam, látott; наказ láss, lásd"],
  ["kérni", "передня основа: -ek, -i"],
  ["ülni", "передня огублена: -ök"],
  ["olvasni", "s / sz / z: olvasol, olvassa"],
  ["mondani", "дві приголосні: mondasz, mondott"],
  ["tanítani", "-ít: голосна скрізь у минулому"],
  ["fizetni", "коротка голосна + t: fizess"],
  ["lakni", "-ik дієслово: lakom, lakik"],
  ["érezni", "випадна голосна: érzek"],
  ["festeni", "-st: fess, fesd"],
  ["megnézni", "префікс після дієслова в наказі"],
];

const IRREGULAR_UA: Record<string, string> = {
  lenni: "бути", menni: "іти, їхати (туди)", jönni: "іти, їхати сюди", enni: "їсти", inni: "пити",
  venni: "купувати; брати", vinni: "нести, везти", tenni: "класти; робити", hinni: "вірити",
};
export const IRREGULAR_VERBS = irregular.families.flatMap((f) => f.verbs);

/** A verb from the content, or a bare item for the irregular ones the course does not teach (lenni, vinni…). */
export function verbItem(hu: string): Item {
  return stemByHu(hu) ?? { id: `guide-${hu}`, type: "word", hu, ua: IRREGULAR_UA[hu] ?? "", pos: "verb", harmony: "front" };
}

export interface GuideTarget {
  href: string;
  view?: string;
  item?: string;
}
export interface RecentEntry extends GuideTarget {
  label: string;
}

const OPEN_KEY = "magyar:guide:open";
const QUERY_KEY = "magyar:guide:q";
const RECENT_KEY = "magyar:guide:recent";
const MAX_RECENT = 6;

/** Open a section page at a view or item: the page picks the target up once on mount. */
export function goTo(t: GuideTarget, push: (path: string) => void, query?: string) {
  try {
    sessionStorage.setItem(OPEN_KEY, JSON.stringify(t));
    if (query) sessionStorage.setItem(QUERY_KEY, JSON.stringify({ q: query, at: Date.now() }));
  } catch {
    // storage blocked: the page opens at its remembered view
  }
  push(t.href);
}

export function takeTarget(href: string): GuideTarget | null {
  try {
    const raw = sessionStorage.getItem(OPEN_KEY);
    if (!raw) return null;
    const t = JSON.parse(raw) as GuideTarget;
    if (t.href !== href) return null;
    sessionStorage.removeItem(OPEN_KEY);
    return t;
  } catch {
    return null;
  }
}

/** How long «back» from a search result still returns to the same results. */
const QUERY_TTL_MS = 10 * 60 * 1000;

/** The query of the search that led to a result, so «back» returns to the same results (once, and only soon after). */
export function takeQuery(): string {
  try {
    const raw = sessionStorage.getItem(QUERY_KEY);
    sessionStorage.removeItem(QUERY_KEY);
    if (!raw) return "";
    const { q, at } = JSON.parse(raw) as { q?: unknown; at?: unknown };
    return typeof q === "string" && typeof at === "number" && Date.now() - at < QUERY_TTL_MS ? q : "";
  } catch {
    return "";
  }
}

export function remembered(key: string): string | null {
  try {
    return localStorage.getItem(`magyar:guide:${key}`);
  } catch {
    return null;
  }
}

export function remember(key: string, value: string) {
  try {
    localStorage.setItem(`magyar:guide:${key}`, value);
  } catch {
    // not remembered: the page opens at its default view next time
  }
}

export function recentEntries(): RecentEntry[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((e) => e && typeof e.label === "string" && typeof e.href === "string") : [];
  } catch {
    return [];
  }
}

export function addRecent(e: RecentEntry) {
  try {
    const list = [e, ...recentEntries().filter((x) => x.label !== e.label)].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // not listed in «Останні»
  }
}

/** The first sentence (shown as the lead) and the rest of a paragraph. */
export function splitLead(text: string): [string, string] {
  const m = /[.!?](\s+)(?=[А-ЯІЇЄҐA-ZÁÉÍÓÖŐÚÜŰ«"])/.exec(text);
  if (!m) return [text, ""];
  const cut = m.index + 1;
  return [text.slice(0, cut), text.slice(cut + m[1].length)];
}
