import { conjugate, hasImperative, IRREGULAR_BASES, isRare, isTransitive, PERSONS, personsOf, slotsFor, slotKey, parseSlot, splitPrefix, tenseLabel, TENSES, type Slot, type Tense } from "./conj";
import { db, withRetry } from "./db";
import { getGating } from "./settings";
import { allVerbs, verbById } from "./verbgroups";
import type { Item } from "./types";

/**
 * "Впізнай форму": the reverse of the conjugation drill. A form is shown
 * (én kérném) and the learner names its tense or mood and its conjugation.
 * What is learnt is about a dozen signs (-na/-ne, -hat/-het, -j-, -t), not
 * thousands of verb cards, so there are no FSRS cards: a series is dealt from
 * the verbs already met in "Картки", and the kinds of form missed most often
 * (kept in meta `forms:stats`) are dealt more often. The guide can also open
 * it for one verb: each kind of form once, and a missed kind again at the end.
 */
export interface FormQuestion {
  /** `<verb id>+<tense>.<def>.<person>` — enough to restore a saved series. */
  key: string;
  item: Item;
  slot: Slot;
  form: string;
}
/** What the learner names: a tense or mood and a conjugation. */
export interface FormKind {
  tense: Tense;
  def: boolean;
}
export const kindKey = (k: FormKind) => `${k.tense}.${k.def ? "def" : "indef"}`;

/** "можливість" without "-hat/-het": the suffix in the label would give the answer away. */
export const kindLabel = (t: Tense) => (t === "pot" ? "можливість" : tenseLabel(t));
export const defLabel = (def: boolean) => (def ? "означена" : "неозначена");

/** Other readings of the form with the same person: kérnénk is both definite and indefinite. */
const unambiguous = (item: Item, slot: Slot, form: string) =>
  !slotsFor(item).some((s) => s.person === slot.person && slotKey(s) !== slotKey(slot) && conjugate(item, s) === form);

/** Null when the form is missing, rare or has two readings for its person: then there is no single right answer. */
export function question(item: Item, slot: Slot): FormQuestion | null {
  if (!personsOf(item).includes(slot.person) || (slot.def && !isTransitive(item)) || (slot.tense === "imp" && !hasImperative(item)) || isRare(item, slot)) return null;
  const form = conjugate(item, slot);
  return form && unambiguous(item, slot, form) ? { key: `${item.id}+${slotKey(slot)}`, item, slot, form } : null;
}

export function questionByKey(key: string): FormQuestion | undefined {
  const [id, slot] = key.split("+");
  const item = verbById.get(id);
  return item && slot ? (question(item, parseSlot(slot)) ?? undefined) : undefined;
}

const pickOne = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
export function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Four answers: the right one, the same tense in the other conjugation, and other tenses. An intransitive verb differs by tense only. */
export function optionsFor(q: FormQuestion): FormKind[] {
  const { item, slot } = q;
  const right = { tense: slot.tense, def: slot.def };
  const others = shuffle(TENSES.filter((t) => t !== slot.tense && (t !== "imp" || hasImperative(item))));
  if (!isTransitive(item)) return shuffle([right, ...others.slice(0, 3).map((tense) => ({ tense, def: false }))]);
  return shuffle([right, { tense: slot.tense, def: !slot.def }, { tense: others[0], def: slot.def }, { tense: others[1], def: Math.random() < 0.5 }]);
}

/** The visible sign of the tense or mood in this form. */
export function signOf({ item, slot }: FormQuestion): string {
  if (IRREGULAR_BASES.includes(splitPrefix(item.hu)[1]) && slot.tense !== "pot" && slot.tense !== "cond" && !(slot.tense === "fut" && item.hu !== "lenni"))
    return "Дієслово неправильне: цю форму треба запамʼятати.";
  switch (slot.tense) {
    case "pres":
      return "Знака часу немає: після основи одразу закінчення особи.";
    case "past":
      return "Знак минулого часу — t або tt після основи.";
    case "fut":
      return "Знак майбутнього часу — fog поруч з інфінітивом.";
    case "pot":
      return "Знак можливості — -hat / -het після основи.";
    case "cond":
      return "Знак умовного способу — -na / -ne або -ná / -né після основи.";
    case "imp":
      return slot.def && slot.person === "2sg"
        ? "Коротка форма наказу для «ти»: -d без j."
        : "Знак наказового способу — j після основи; після s, sz, z і t воно зливається з основою (olvass, nézz, fizess, taníts).";
  }
}

// ——— Dealing ———

const STATS_KEY = "forms:stats";
type Stats = Record<string, { n: number; right: number }>;
const getStats = async (): Promise<Stats> => ((await withRetry(() => db.meta.get(STATS_KEY)))?.v as Stats | undefined) ?? {};

/** Remembers the answer for its kind of form; older answers fade, so a kind learnt since stops being dealt more often. */
export async function recordKind(kind: FormKind, right: boolean) {
  const all = await getStats();
  const s = all[kindKey(kind)] ?? { n: 0, right: 0 };
  const fade = s.n >= 12 ? 0.9 : 1;
  await withRetry(() => db.meta.put({ k: STATS_KEY, v: { ...all, [kindKey(kind)]: { n: s.n * fade + 1, right: s.right * fade + (right ? 1 : 0) } } }));
}

/** One question of this kind about this verb, with a random person; null when every form of the kind has two readings. */
export function questionOfKind(item: Item, kind: FormKind, not?: string): FormQuestion | null {
  const qs = PERSONS.map((person) => question(item, { ...kind, person })).filter((q): q is FormQuestion => !!q);
  return pickOne(qs.filter((q) => q.key !== not)) ?? qs[0] ?? null;
}

/** The test of one verb, opened from its tables in the guide: every tense and mood in both conjugations, once each. */
export const verbSeries = (item: Item): FormQuestion[] =>
  shuffle(
    TENSES.flatMap((tense) => [false, true].map((def) => questionOfKind(item, { tense, def }))).filter((q): q is FormQuestion => !!q),
  );

const VERB_KEY = "magyar:forms:verb";
/** Asks the page to test one verb; it picks the request up once on opening. */
export function requestVerbTest(hu: string) {
  try {
    sessionStorage.setItem(VERB_KEY, hu);
  } catch {
    // No storage: the page opens with a mixed series.
  }
}
export function takeVerbTest(): string | null {
  try {
    const hu = sessionStorage.getItem(VERB_KEY);
    sessionStorage.removeItem(VERB_KEY);
    return hu;
  } catch {
    return null;
  }
}
export const verbTestRequested = () => {
  try {
    return !!sessionStorage.getItem(VERB_KEY);
  } catch {
    return false;
  }
};

export const SERIES = 20;
const MIN_VERBS = 5;

/** A new series from the verbs met in "Картки" (all of them with gating off); empty until a few have been met. */
export async function dealSeries(): Promise<FormQuestion[]> {
  let verbs = allVerbs;
  if ((await getGating()) !== "off") {
    const seen = new Set((await withRetry(() => db.cards.where("exercise").equals("recognize").toArray())).filter((c) => c.state !== 0).map((c) => c.itemId));
    verbs = allVerbs.filter((v) => seen.has(v.id));
    if (verbs.length < MIN_VERBS) return [];
  }
  const transitive = verbs.filter(isTransitive);
  const stats = await getStats();
  const kinds = TENSES.flatMap((tense) => (transitive.length ? [false, true] : [false]).map((def) => ({ tense, def })));
  // Missed kinds up to four times as often; fog + infinitive is easy to spot, so it comes less often.
  const weight = (k: FormKind) => {
    const s = stats[kindKey(k)];
    return (1 + 3 * (s ? 1 - s.right / s.n : 0.5)) * (k.tense === "fut" ? 0.4 : 1);
  };
  const total = kinds.reduce((a, k) => a + weight(k), 0);
  const out: FormQuestion[] = [];
  const keys = new Set<string>();
  let last = "";
  for (let tries = 0; out.length < SERIES && tries < 1000; tries++) {
    let r = Math.random() * total;
    const kind = kinds.find((k) => (r -= weight(k)) < 0) ?? kinds[0];
    // Mostly transitive verbs: only they have both conjugations to tell apart.
    const item = pickOne(transitive.length && (kind.def || Math.random() < 0.75) ? transitive : verbs);
    const q = question(item, { ...kind, person: pickOne(PERSONS) });
    if (!q || keys.has(q.key) || item.id === last) continue;
    keys.add(q.key);
    last = item.id;
    out.push(q);
  }
  return out;
}
