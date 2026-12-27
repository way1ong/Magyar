import { allItems } from "./content";
import { conjugate, isPrefixWord, isTransitive, askablePersons, type Person } from "./conj";
import type { ConjTask } from "./conjcards";

/**
 * Real sentences for the conjugation drill: a verb form found in an example
 * or phrase of the content becomes a gap — "Kijevben ___." (én, минулий) →
 * születtem. The verb's own example is tried first, then every sentence.
 * Forms shorter than three letters or equal to a non-verb word (vár, fél)
 * are skipped, and a form shared by the present and the imperative
 * (várjuk) counts as imperative only in a sentence ending in "!".
 * A form that is the same in the definite and the indefinite conjugation
 * (past 1sg olvastam, -ik present 1sg eszem) cannot show which one the
 * sentence uses ("Nem eszem húst." is indefinite), so such sentences are
 * used only when no other person has one, and are flagged `shared`.
 * Computed lazily per task and cached — a scan is ~6 persons × 900 sentences.
 */
export interface Cloze {
  /** Sentence with the form replaced by ___ . */
  hu: string;
  /** Its translation. */
  ua: string;
  /** The original sentence. */
  full: string;
  person: Person;
  form: string;
  /** The form is identical in the other conjugation (definite ↔ indefinite): the sentence does not tell them apart. */
  shared: boolean;
}

interface Sentence {
  hu: string;
  ua: string;
  owner: string;
  /** Lower-cased text for a cheap substring check before the regex. */
  low: string;
}

let sentences: Sentence[] | null = null;
let nonVerbs: Set<string> | null = null;

function corpus(): Sentence[] {
  if (sentences) return sentences;
  sentences = [];
  for (const it of allItems) {
    if (it.example?.hu && it.example.ua) sentences.push({ hu: it.example.hu, ua: it.example.ua, owner: it.id, low: it.example.hu.toLowerCase() });
    if (it.type === "phrase" && /\s/.test(it.hu)) sentences.push({ hu: it.hu, ua: it.ua, owner: it.id, low: it.hu.toLowerCase() });
  }
  return sentences;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const formRe = (form: string) => new RegExp(`(^|[^\\p{L}])(${escapeRe(form).replace(/ /g, "\\s+")})(?=[^\\p{L}]|$)`, "iu");

/**
 * Verb forms that are also another word: érted/értem/érte… are "for you/me/
 * him" (postposition ért + person), not érteni; the present of fogni looks
 * like the future auxiliary (fogok dolgozni). Such a form is skipped, for
 * fogni only in sentences that also hold an infinitive.
 */
const HOMONYMS = new Set(["értem", "érted", "érte", "értünk", "értetek", "értük"]);
const looksLikeFuture = (verb: string, s: string) => verb === "fogni" && /\p{L}+ni\b/u.test(s);

const cache = new Map<string, Cloze[]>();

/** Every sentence/person pair that fits the task; the verb's own example first. */
export function clozesFor(task: ConjTask): Cloze[] {
  const hit = cache.get(task.id);
  if (hit) return hit;
  nonVerbs ??= new Set(allItems.filter((i) => i.type === "word" && i.pos !== "verb").map((i) => i.hu.toLowerCase()));
  const clear: Cloze[] = [];
  const twins: Cloze[] = [];
  const { item, tense, def } = task;
  const tr = isTransitive(item);
  for (const person of askablePersons(item, tense, def)) {
    const form = conjugate(item, { tense, def, person });
    if (!form || form.length < 3 || nonVerbs.has(form.toLowerCase()) || HOMONYMS.has(form.toLowerCase())) continue;
    const shared = tr && conjugate(item, { tense, def: !def, person }) === form;
    const out = shared ? twins : clear;
    if (out.length >= 6) continue;
    const twin = tense === "pres" ? "imp" : tense === "imp" ? "pres" : null;
    const ambiguous = twin ? conjugate(item, { tense: twin, def, person }) === form : false;
    const low = form.toLowerCase().split(" ")[0];
    const re = formRe(form);
    const all = corpus();
    const own = all.filter((s) => s.owner === item.id);
    const rest = all.filter((s) => s.owner !== item.id);
    for (const s of [...own, ...rest]) {
      if (!s.low.includes(low)) continue;
      if (ambiguous && (tense === "imp") !== s.hu.trim().endsWith("!")) continue;
      if (looksLikeFuture(item.hu, s.hu)) continue;
      const m = re.exec(s.hu);
      if (!m) continue;
      const start = m.index + m[1].length;
      // "értek egyet", "nézd meg": the form belongs to a prefixed verb (egyetérteni, megnézni), not to this one.
      const next = s.hu.slice(start + m[2].length).match(/^\s+(\p{L}+)/u)?.[1];
      if (next && isPrefixWord(next)) continue;
      out.push({ hu: s.hu.slice(0, start) + "___" + s.hu.slice(start + m[2].length), ua: s.ua, full: s.hu, person, form, shared });
      if (out.length >= 6) break;
    }
    if (clear.length >= 6) break;
  }
  const out = clear.length ? clear : twins;
  cache.set(task.id, out);
  return out;
}

/** One cloze at random, or null when no sentence uses the task's forms. */
export function pickCloze(task: ConjTask): Cloze | null {
  const xs = clozesFor(task);
  return xs.length ? xs[Math.floor(Math.random() * xs.length)] : null;
}
