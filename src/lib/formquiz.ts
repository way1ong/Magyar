import { conjugate, hasImperative, IRREGULAR_BASES, isRare, isTransitive, PERSONS, personsOf, PRONOUN, slotsFor, slotKey, parseSlot, splitPrefix, tenseLabel, TENSES, type Slot, type Tense } from "./conj";
import { IRREGULAR_VERBS, verbItem } from "./guide";
import { db, withRetry } from "./db";
import { getGating } from "./settings";
import { allVerbs, verbById } from "./verbgroups";
import type { Item } from "./types";

/**
 * "Впізнай форму": the reverse of the conjugation drill. A form is shown
 * (kérném) and the learner names its tense or mood and its conjugation.
 * What is learnt is about a dozen signs (-na/-ne, -hat/-het, -j-, -t), not
 * thousands of verb cards, so there are no FSRS cards: a series is dealt from
 * the verbs already met in "Картки", and the kinds of form missed most often
 * (kept in meta `forms:stats`) are dealt more often. The guide can also open
 * it for one verb: all its forms, and a missed one again at the end.
 */
export interface FormQuestion {
  /** `<verb id>+<tense>.<def>.<person>` — enough to restore a saved series. */
  key: string;
  item: Item;
  /** The first reading of the form. */
  slot: Slot;
  form: string;
  /** Every reading, in any person, since the person is not told: kérnénk is indefinite and definite, várják present and imperative, kértek present «ti» and past «ők». */
  readings: Slot[];
}
/** One kind of form as the model has it. */
export interface FormKind {
  tense: Tense;
  def: boolean;
}
export const kindKey = (k: FormKind) => `${k.tense}.${k.def ? "def" : "indef"}`;

/**
 * An answer the learner picks. Three sorts of forms have two readings, and each
 * has its own answer: the same in both conjugations (kérnénk; kérnék «én» and
 * «ők»), in the present and the imperative (várják), or in the present «ti»
 * and the past «ők» (kértek).
 */
type Time = Tense | "presimp" | "prespast";
type Defs = "indef" | "def" | "both";
export interface FormAnswer {
  time: Time;
  defs: Defs;
}
export const answerKey = (a: FormAnswer) => `${a.time}.${a.defs}`;
export const answerOf = ({ readings: r }: FormQuestion): FormAnswer => ({
  time: r.length > 1 && r[0].tense !== r[1].tense ? (r[1].tense === "past" ? "prespast" : "presimp") : r[0].tense,
  defs: r.length > 1 && r[0].def !== r[1].def ? "both" : r[0].def ? "def" : "indef",
});

/** "можливість" without "-hat/-het": the suffix in the label would give the answer away. */
export const timeLabel = (t: Time) => (t === "presimp" ? "теперішній або наказовий" : t === "prespast" ? "теперішній або минулий" : t === "pot" ? "можливість" : tenseLabel(t));
export const defsLabel = (d: Defs) => (d === "both" ? "обидві відміни" : d === "def" ? "означена" : "неозначена");
export const answerLabel = (a: FormAnswer, tr: boolean) => `${timeLabel(a.time)}${tr ? ` · ${defsLabel(a.defs)}${a.defs === "both" ? "" : " відміна"}` : ""}`;

/**
 * What a wrong answer says, in terms of this verb: the form it stands for; for
 * a double answer whose two forms differ, each of them (tudnák is definite
 * only: the indefinite is tudnának); for one half of a double answer, that
 * the form has another reading too.
 */
export function whyWrong(q: FormQuestion, a: FormAnswer): { text: string; forms: { label: string; form: string }[] } {
  const { item, slot, form } = q;
  const defs = a.defs === "both" ? [false, true] : [a.defs === "def"];
  const slots: Omit<Slot, "def">[] =
    a.time === "prespast"
      ? [{ tense: "pres", person: "2pl" }, { tense: "past", person: "3pl" }]
      : [...(a.time === "presimp" ? (["pres", "imp"] as Tense[]) : [a.time])].map((tense) => ({ tense, person: slot.person }));
  const all = slots.flatMap((s) =>
    defs.map((def) => ({
      label: [slots.length > 1 ? kindName[s.tense] : "", defs.length > 1 ? defsLabel(def ? "def" : "indef") : "", `(${PRONOUN[s.person]})`].filter(Boolean).join(" "),
      form: conjugate(item, { ...s, def }),
    })),
  );
  const label = answerLabel(a, isTransitive(item));
  if (new Set(all.map((x) => x.form)).size > 1) return { text: `${label} — ні, бо ці форми різні:`, forms: all };
  if (all[0].form === form) return { text: "Це правда, але не все: форма має ще одне значення.", forms: [] };
  return { text: `${label} — це`, forms: [{ label: `(${PRONOUN[slots[0].person]})`, form: all[0].form }] };
}
const kindName: Record<Tense, string> = { pres: "теперішній", past: "минулий", fut: "майбутній", pot: "можливість", imp: "наказовий", cond: "умовний" };

/** Null when the verb has no such form or hardly anyone says it (rare). */
export function question(item: Item, slot: Slot): FormQuestion | null {
  if (!personsOf(item).includes(slot.person) || (slot.def && !isTransitive(item)) || (slot.tense === "imp" && !hasImperative(item)) || isRare(item, slot)) return null;
  const form = conjugate(item, slot);
  if (!form) return null;
  const readings = slotsFor(item).filter((s) => conjugate(item, s) === form);
  return { key: `${item.id}+${slotKey(readings[0])}`, item, slot: readings[0], form, readings };
}

const guideVerbs = new Map(IRREGULAR_VERBS.map((hu) => [verbItem(hu).id, verbItem(hu)]));
export function questionByKey(key: string): FormQuestion | undefined {
  const [id, slot] = key.split("+");
  const item = verbById.get(id) ?? guideVerbs.get(id);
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

/**
 * Six answers for a transitive verb: three tenses in rows, each with the same
 * two conjugation answers, so the set itself does not hint at the right one.
 * An intransitive verb differs by tense only: four answers.
 */
export function optionsFor(q: FormQuestion): FormAnswer[] {
  const right = answerOf(q);
  const tr = isTransitive(q.item);
  const imp = hasImperative(q.item);
  // A verb used only of things has no «ti», so no kértek; only definite forms are shared with the imperative.
  const twins: Time[] = [...(personsOf(q.item).length === 6 ? (["prespast"] as const) : []), ...(tr && imp ? (["presimp"] as const) : [])];
  // When a double answer is right, its two halves are not offered: each would be half right.
  const halves: Time[] = right.time === "presimp" ? ["pres", "imp"] : right.time === "prespast" ? ["pres", "past"] : [];
  const pool = [...TENSES.filter((t) => t !== "imp" || imp), ...twins].filter((t) => t !== right.time && !halves.includes(t));
  if (!tr) return shuffle([right.time, ...shuffle(pool).slice(0, 3)]).map((time) => ({ time, defs: "indef" }));
  const times = shuffle([right.time, ...shuffle(pool).slice(0, 2)]);
  const defs = shuffle<Defs>([right.defs, pickOne((["indef", "def", "both"] as Defs[]).filter((d) => d !== right.defs))]);
  return times.flatMap((time) => defs.map((d) => ({ time, defs: d })));
}

/** The visible sign of the tense or mood in this form. */
export function signOf({ item, slot, readings }: FormQuestion): string {
  if (readings[1]?.tense === "past" && readings[0].tense === "pres") return "Форма-двійник: «ti» в теперішньому часі й «ők» у минулому; що мають на увазі, видно з речення.";
  if (readings.length > 1 && readings[0].tense !== readings[1].tense) return "З обʼєктом ця форма однакова в теперішньому часі й у наказі; що мають на увазі, видно з речення.";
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
export async function recordKinds(kinds: FormKind[], right: boolean) {
  const all = { ...(await getStats()) };
  for (const kind of kinds) {
    const s = all[kindKey(kind)] ?? { n: 0, right: 0 };
    const fade = s.n >= 12 ? 0.9 : 1;
    all[kindKey(kind)] = { n: s.n * fade + 1, right: s.right * fade + (right ? 1 : 0) };
  }
  await withRetry(() => db.meta.put({ k: STATS_KEY, v: all }));
}

/** The test of one verb, opened from its tables in the guide: every form it has, all tenses, conjugations and persons mixed. */
export function verbSeries(item: Item): FormQuestion[] {
  const all = new Map<string, FormQuestion>();
  for (const s of slotsFor(item)) {
    const q = question(item, s);
    if (q) all.set(q.key, q);
  }
  return shuffle([...all.values()]);
}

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
