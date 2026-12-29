import data from "@content/mood-hints.json";
import { conjTasks } from "./conjcards";
import { clozesFor } from "./conjcloze";
import { isTransitive, type Tense } from "./conj";
import type { Item } from "./types";

/**
 * "When is it used?" for the three moods a learner mixes up — -hat/-het,
 * imperative, conditional (content/mood-hints.json): the situations with an
 * example each, and one sentence with the verb on screen. That sentence is
 * hand-written for the irregular and model verbs, else a real one from the
 * course; without either there is none.
 */
export type Mood = "pot" | "imp" | "cond";
export interface MoodSentence {
  hu: string;
  ua: string;
}
export interface MoodHintData {
  when: string;
  uses: (MoodSentence & { use: string })[];
  note?: string;
}

const verbs = data.verbs as Record<string, Partial<Record<Mood, MoodSentence>>>;
export const moodHint = (mood: Mood) => (data.moods as Record<Mood, MoodHintData>)[mood];
export const isMood = (t: Tense): t is Mood => t === "pot" || t === "imp" || t === "cond";

export function moodSentence(item: Item, mood: Mood): MoodSentence | undefined {
  const own = verbs[item.hu]?.[mood];
  if (own) return own;
  for (const def of isTransitive(item) ? [false, true] : [false]) {
    const task = conjTasks.find((t) => t.item.id === item.id && t.tense === mood && t.def === def);
    // An imperative without "!" may be a present form that looks the same (adják át).
    const c = task && clozesFor(task).find((x) => mood !== "imp" || x.full.trim().endsWith("!"));
    if (c) return { hu: c.full, ua: c.ua };
  }
}
