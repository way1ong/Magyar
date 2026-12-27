import { allItems, packIndexOf, packs } from "./content";
import { orderNote } from "./wordorder";

/**
 * "Речення": rebuild a Hungarian sentence from its shuffled words, given the
 * translation. Tasks come from the packs' curated `sentences` (each with a
 * note on the word order) and from every example sentence and multi-word
 * phrase in the content (3–12 words, no placeholders). The curated order is
 * the neutral one; Hungarian allows others, which the note explains.
 * Card key: `sentence:<id>` — the sentence id, or the item id for examples.
 */
export interface SentenceTask {
  id: string;
  hu: string;
  ua: string;
  /** Words to arrange, in the right order, with the sentence-final mark stripped. */
  words: string[];
  /** ".", "!" or "?" — shown at the end of the answer line. */
  end: string;
  /** Where the verb is and why the words stand in this order; generated on first read. */
  readonly note: string;
  packIndex: number;
  /** The line a phrase answers (Item.ctx), shown above the translation. */
  ctx?: { hu: string; ua: string };
}

export const QUESTION_WORDS = new Set(["ki", "kik", "kit", "kinek", "kivel", "kié", "mi", "mik", "mit", "mire", "miről", "hol", "hova", "hová", "honnan", "mikor", "mióta", "meddig", "hogy", "hogyan", "miért", "mennyi", "mennyibe", "hány", "hányadik", "hánykor", "melyik", "milyen", "merre"]);

/** Words that stay capitalised when shuffled: seen capitalised mid-sentence somewhere in the content. */
const properNouns = new Set<string>(["Ön", "Önök", "Önt", "Önnek", "Önnel"]);
const sources: { id: string; hu: string; ua: string; note?: string; ctx?: { hu: string; ua: string } }[] = [];
for (const p of packs) {
  for (const sn of p.sentences ?? []) sources.push(sn);
}
for (const it of allItems) {
  if (it.example?.hu && it.example.ua) sources.push({ id: it.id, hu: it.example.hu, ua: it.example.ua });
  else if (it.type === "phrase") sources.push({ id: it.id, hu: it.hu, ua: it.ua, ctx: it.ctx });
}
for (const s of sources) {
  const ws = s.hu.split(/\s+/);
  ws.forEach((w, i) => {
    const bare = w.replace(/[.!?…,;:()"]/g, "");
    // Capitalised after another word that does not end a clause, and not a question word (Milyen after "Kérdés:").
    if (i > 0 && /^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(bare) && !/[.!?:]$/.test(ws[i - 1]) && !QUESTION_WORDS.has(bare.toLowerCase())) properNouns.add(bare);
  });
}

function toTask(src: { id: string; hu: string; ua: string; note?: string; ctx?: { hu: string; ua: string } }): SentenceTask | null {
  const hu = src.hu.trim();
  if (/[…_/]/.test(hu) || /\.\.\./.test(hu)) return null;
  const m = hu.match(/^(.*?)([.!?]+)$/);
  const body = (m ? m[1] : hu).trim();
  const end = m ? m[2] : "";
  const words = body.split(/\s+/).filter(Boolean);
  if (words.length < 3 || words.length > 12) return null;
  // The first word loses its capital unless it is a proper noun, so it does not give its place away.
  const first = words[0];
  if (!properNouns.has(first.replace(/[,;:]/g, "")) && !/^[A-ZÁÉÍÓÖŐÚÜŰ]{2}/.test(first)) words[0] = first[0].toLowerCase() + first.slice(1);
  return {
    id: src.id, hu, ua: src.ua, words, end, packIndex: packIndexOf(src.id), ctx: src.ctx,
    get note() { return src.note ?? orderNote(hu); },
  };
}

const seen = new Set<string>();
const tasks = new Map<string, SentenceTask>();
for (const s of sources) {
  const t = toTask(s);
  if (!t) continue;
  const key = t.hu.toLowerCase();
  if (seen.has(key)) continue;
  seen.add(key);
  tasks.set(t.id, t);
}

export const sentenceTasks: SentenceTask[] = [...tasks.values()];
export const sentenceTaskById = (id: string) => tasks.get(id);

/** Case-insensitive comparison of the learner's order with the sentence. */
export const sameOrder = (a: string[], b: string[]) => a.length === b.length && a.every((w, i) => w.toLowerCase() === b[i].toLowerCase());
