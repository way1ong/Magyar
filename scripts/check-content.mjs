// Validates /content/*.json: unique ids, required fields, harmony sanity,
// and that every pattern example is exactly what apply() produces.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = new URL("../content/", import.meta.url);
const HARMONY = ["back", "front", "front_rounded"];
const POS = ["noun", "verb", "adj", "adv", "pron", "num", "phrase", "other"];
const ROLES = ["person", "place", "thing", "time", "food", "group", "abstract"];
// Tags that explain why the explicit harmony differs from guessHarmony().
const EXCEPTION_TAGS = ["mixed-vowel", "compound", "exception"];

const ids = new Set();
let errors = 0;
let warnings = 0;
const err = (m) => { console.error("✗", m); errors++; };
const warn = (m) => { console.warn("!", m); warnings++; };

// Use the app's own rules (src/lib/harmony.ts), bundled with esbuild.
import { loadLib } from "./load-lib.mjs";
const harmony = await loadLib("src/lib/harmony.ts");

const packs = readdirSync(dir)
  .filter((f) => /^[abc]\d-\d\d\.json$/.test(f))
  .sort()
  .map((f) => ({ f, pack: JSON.parse(readFileSync(join(dir.pathname, f), "utf8")) }));

// One Ukrainian side, one answer: two cards with the same Ukrainian side but a
// different Hungarian answer make "UA → HU" a guess. Tell them apart with a
// short hint in brackets (розм., книжн., офіц., ти / Ви, or the meaning) or a
// context line (ctx). A question mark counts ("Відчинено?" is not "відчинено").
const uaKey = (s) => s.toLowerCase().replace(/[.!,;:«»"…]/g, " ").replace(/\s+/g, " ").trim();
const huKey = (s) => s.toLowerCase().replace(/[.!?,;:«»"…]/g, "").replace(/\s+/g, " ").trim();
function checkSides(where, items) {
  const by = new Map();
  for (const it of items) {
    if (it.ctx !== undefined && (typeof it.ctx?.hu !== "string" || typeof it.ctx?.ua !== "string" || !it.ctx.hu || !it.ctx.ua)) err(`${where}/${it.id}: ctx needs hu and ua`);
    if (it.alt !== undefined && (!Array.isArray(it.alt) || !it.alt.length || it.alt.some((a) => typeof a !== "string" || !a || huKey(a) === huKey(it.hu)))) err(`${where}/${it.id}: alt must list other answers`);
    const k = `${uaKey(it.ua)}|${it.ctx?.hu ?? ""}`;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(it);
  }
  for (const group of by.values()) {
    if (new Set(group.map((it) => huKey(it.hu))).size < 2) continue;
    err(`${where}: same Ukrainian side «${group[0].ua}» for ${group.map((it) => `${it.hu} (${it.id})`).join(", ")} — add a hint in brackets or ctx`);
  }
}

checkSides("course", packs.flatMap(({ pack }) => pack.items ?? []));

// Pass 1: items and ids across all packs (examples may reference earlier packs).
const stems = new Map(); // hu → item, for words with a harmony class
const allTags = new Set();
for (const { f, pack } of packs) {
  if (!pack.id || !pack.level || !Array.isArray(pack.items)) err(`${f}: bad pack shape`);
  for (const it of pack.items) {
    if (!it.id || !it.hu || !it.ua || !it.pos || !it.type) err(`${f}: item missing fields: ${JSON.stringify(it)}`);
    if (ids.has(it.id)) err(`${f}: duplicate id ${it.id}`);
    ids.add(it.id);
    if (!POS.includes(it.pos)) err(`${it.id}: bad pos "${it.pos}"`);
    for (const t of it.tags ?? []) allTags.add(t);
    if (it.harmony && !HARMONY.includes(it.harmony)) err(`${it.id}: bad harmony`);
    if (it.type === "word" && (it.pos === "noun" || it.pos === "adj") && !it.harmony) {
      err(`${it.id}: noun/adj needs "harmony"`);
    }
    if (it.type === "word" && it.pos === "verb" && !it.hu.includes(" ") && !it.harmony) err(`${it.id}: verb needs "harmony" (for conjugation)`);
    if (it.conj) {
      if (it.pos !== "verb") err(`${it.id}: conj only makes sense on verbs`);
      const ok = ["ik", "tr", "stem", "vstem", "pastStem", "past", "link", "forms", "imp", "persons", "rare"];
      for (const k of Object.keys(it.conj)) if (!ok.includes(k)) err(`${it.id}: unknown conj.${k}`);
      if (it.conj.past && !["t", "ott", "full", "tt"].includes(it.conj.past)) err(`${it.id}: bad conj.past "${it.conj.past}"`);
      if (it.conj.persons !== undefined && !["3", "3sg"].includes(it.conj.persons)) err(`${it.id}: conj.persons must be "3" or "3sg"`);
      if (it.conj.rare !== undefined && !(Array.isArray(it.conj.rare) && it.conj.rare.every((k) => /^(pres|past|fut|pot|imp|cond)\.(indef|def)\.[123](sg|pl)$/.test(k)))) err(`${it.id}: conj.rare must list slot keys like "pres.indef.1sg"`);
      if (it.conj.link !== undefined && it.conj.link !== false) err(`${it.id}: conj.link may only be false`);
      if (it.conj.imp !== undefined && it.conj.imp !== false && typeof it.conj.imp !== "string") err(`${it.id}: conj.imp must be a stem or false`);
    }
    if (it.forms) {
      const ok = ["stem", "low", "j", "acc", "pl", "p1", "p2", "p3", "s", "comp", "ord", "adv", "u"];
      for (const k of Object.keys(it.forms)) if (!ok.includes(k)) err(`${it.id}: unknown forms.${k}`);
      if (it.pos === "verb") {
        if (Object.keys(it.forms).some((k) => k !== "stem")) err(`${it.id}: a verb's forms may only override "stem" (for -ás/-és)`);
      } else if (it.pos === "num") {
        if (Object.keys(it.forms).some((k) => !["stem", "low", "ord"].includes(k))) err(`${it.id}: a numeral's forms may only be stem/low/ord (for -dik)`);
      } else if (it.pos !== "noun" && it.pos !== "adj") err(`${it.id}: forms only make sense on nouns, adjectives, verbs and numerals`);
    }
    if (it.type === "word" && it.harmony) {
      if (stems.has(it.hu)) err(`${it.id}: stem "${it.hu}" already defined by ${stems.get(it.hu).id}`);
      else stems.set(it.hu, it);
      if (harmony) {
        // Verbs: the class is that of the stem, not of the infinitive's -ni (főzni → főz → front_rounded).
        const guess = harmony.guessHarmony(it.pos === "verb" ? (it.conj?.stem ?? harmony.infinitiveStem(it.hu)) : it.hu);
        const explained = (it.tags ?? []).some((t) => EXCEPTION_TAGS.includes(t));
        if (guess !== it.harmony && !explained) {
          warn(`${it.id}: harmony "${it.harmony}" ≠ guess "${guess}" — tag it mixed-vowel/compound/exception if intended`);
        }
      }
    }
  }
}

// Pass 2: patterns (all packs), so pack-level examples can use any of them.
const patterns = new Map();
for (const { f, pack } of packs) {
  for (const p of pack.patterns ?? []) {
    if (!p.id || !p.forms?.back || !p.forms?.front || !p.forms?.front_rounded) err(`${f}: pattern ${p.id} missing forms`);
    if (ids.has(p.id)) err(`${f}: duplicate id ${p.id}`);
    ids.add(p.id);
    patterns.set(p.id, p);
    if (p.attachesTo && (!Array.isArray(p.attachesTo) || p.attachesTo.some((x) => !POS.includes(x)))) {
      err(`${p.id}: bad attachesTo ${JSON.stringify(p.attachesTo)}`);
    }
    if (p.attachesTag !== undefined && typeof p.attachesTag !== "string") err(`${p.id}: attachesTag must be a string`);
    if (p.roles && (!Array.isArray(p.roles) || p.roles.some((r) => !ROLES.includes(r)))) err(`${p.id}: bad roles ${JSON.stringify(p.roles)}`);
    if (p.inflect && !["acc", "pl", "p1", "p2", "p3", "s", "comp", "ord", "adv", "u", "stul"].includes(p.inflect)) err(`${p.id}: bad inflect "${p.inflect}"`);
    if (!p.short) warn(`${p.id}: no "short" gloss — exercises fall back to the meaning`);
    if (p.afterVowel !== undefined && typeof p.afterVowel !== "string" && !(p.afterVowel?.back && p.afterVowel?.front && p.afterVowel?.front_rounded)) err(`${p.id}: afterVowel must be a string or {back, front, front_rounded}`);
    if (p.fromInfinitive !== undefined && typeof p.fromInfinitive !== "boolean" && !["plain", "past", "caus"].includes(p.fromInfinitive)) err(`${p.id}: fromInfinitive must be true/false, "plain", "past" or "caus"`);
    const FRAME_KEYS = [...ROLES, "adj", "verb", "num", "*"];
    for (const [k, fr] of Object.entries(p.frames ?? {})) {
      if (!FRAME_KEYS.includes(k) && !allTags.has(k)) err(`${p.id}: frames.${k} — unknown role/pos/tag`);
      if (!fr?.hu?.includes("___") || !fr?.ua?.includes("___")) err(`${p.id}: frames.${k} needs "___" in hu and ua`);
    }
    if (!p.frames) warn(`${p.id}: no "frames" — Harmony and Builder show the word without a sentence`);
    if (p.fromInfinitive && !(p.attachesTo ?? []).includes("verb")) err(`${p.id}: fromInfinitive needs attachesTo: ["verb"]`);
    if (p.attachesTag && (p.attachesTo ?? []).includes("verb")) {
      for (const { pack: q } of packs) for (const it of q.items) {
        if (it.pos === "verb" && (it.tags ?? []).includes(p.attachesTag) && !it.harmony) warn(`${it.id}: tagged "${p.attachesTag}" for ${p.id} but has no harmony — not a stem`);
      }
    }
  }
}

// Pass 3: examples. Each one whose stem is a known word becomes a Builder task,
// so its result must be exactly what apply() produces.
const taskIds = new Set();
const checkExample = (where, p, ex) => {
  if (!ex.stem || !ex.result || !ex.ua) { err(`${where}: example missing fields: ${JSON.stringify(ex)}`); return 0; }
  // The Ukrainian side is the question: it must not contain the Hungarian answer.
  if (/\p{Script=Latin}{3}/u.test(ex.ua.replace(/PIN/g, ""))) err(`${where}: ${ex.result} — Hungarian in the Ukrainian prompt: ${ex.ua}`);
  if (ex.frame && !(ex.frame.hu?.includes("___") && ex.frame.ua?.includes("___"))) err(`${where}: ${ex.result} — frame needs "___" in hu and ua`);
  if (ex.frame && /(^|\s)[Aa]z ___/.test(ex.frame.hu)) err(`${where}: ${ex.result} — write "a ___", fillFrame() turns it into "az" before a vowel`);
  const stem = stems.get(ex.stem);
  if (!stem) {
    warn(`${where}: example stem "${ex.stem}" is not a word with harmony — not used by the Builder`);
    return 0;
  }
  const id = `${stem.id}+${p.id}`;
  if (taskIds.has(id)) { warn(`${where}: duplicate builder task ${id} — only the first is used`); return 0; }
  taskIds.add(id);
  if (harmony) {
    const got = harmony.apply(stem.hu, p, stem.harmony, stem.forms, stem);
    if (got !== ex.result) err(`${where}: ${ex.stem} → apply() gives "${got}", example says "${ex.result}"`);
  }
  return 1;
};
for (const { f, pack } of packs) {
  let tasks = 0;
  for (const p of pack.patterns ?? []) for (const ex of p.examples ?? []) tasks += checkExample(p.id, p, ex);
  // Sentences for the word-order exercise: id under the pack, 3–12 words, no placeholders.
  const sentIds = new Set();
  for (const sn of pack.sentences ?? []) {
    if (!sn.id?.startsWith(pack.id + "-s")) err(`${f} sentences: bad id ${sn.id}`);
    if (sentIds.has(sn.id)) err(`${f} sentences: duplicate id ${sn.id}`);
    sentIds.add(sn.id);
    if (!sn.hu || !sn.ua) err(`${f} sentences/${sn.id}: hu and ua are required`);
    const n = (sn.hu ?? "").trim().split(/\s+/).length;
    if (n < 3 || n > 12) err(`${f} sentences/${sn.id}: ${n} words (need 3–12)`);
    if (/[…_/]/.test(sn.hu ?? "")) err(`${f} sentences/${sn.id}: placeholder in hu`);
    if (!/[.!?]$/.test(sn.hu ?? "")) err(`${f} sentences/${sn.id}: hu must end with . ! or ?`);
  }
  // Dialogues: id under the pack, 3–6 lines with hu/ua, a question whose answer index is valid.
  const diaIds = new Set();
  for (const d of pack.dialogues ?? []) {
    if (!d.id?.startsWith(pack.id + "-d")) err(`${f} dialogues: bad id ${d.id}`);
    if (diaIds.has(d.id)) err(`${f} dialogues: duplicate id ${d.id}`);
    diaIds.add(d.id);
    if (!d.title) err(`${f} dialogues/${d.id}: title required`);
    if (!Array.isArray(d.lines) || d.lines.length < 3 || d.lines.length > 6) err(`${f} dialogues/${d.id}: 3–6 lines`);
    for (const l of d.lines ?? []) if (!l.who || !l.hu || !l.ua) err(`${f} dialogues/${d.id}: line needs who, hu, ua`);
    const q = d.question;
    if (!q?.q || !Array.isArray(q.options) || q.options.length < 2 || !(q.answer >= 0 && q.answer < q.options.length)) err(`${f} dialogues/${d.id}: bad question`);
    if (q && new Set(q.options).size !== q.options.length) err(`${f} dialogues/${d.id}: duplicate options`);
  }
  for (const ex of pack.examples ?? []) {
    const p = patterns.get(ex.pattern);
    if (!p) { err(`${f}: example for unknown pattern "${ex.pattern}"`); continue; }
    tasks += checkExample(`${f} examples/${p.id}`, p, ex);
  }
  console.log(`✓ ${f}: ${pack.items.length} items, ${(pack.patterns ?? []).length} patterns, ${tasks} builder tasks`);
}

// Personal topics (/content/personal/*.json, lib/personal.ts): own schema, no suffix patterns.
const pdir = new URL("../content/personal/", import.meta.url);
const pids = new Set();
for (const f of readdirSync(pdir).filter((x) => x.endsWith(".json")).sort()) {
  const t = JSON.parse(readFileSync(join(pdir.pathname, f), "utf8"));
  const tag = `personal/${f}`;
  if (!t.id || !t.title || !t.titleHu || !t.icon || !Array.isArray(t.themes) || !Array.isArray(t.items) || !Array.isArray(t.dialogues) || !Array.isArray(t.texts)) err(`${tag}: bad topic shape`);
  checkSides(tag, t.items ?? []);
  const themes = new Set((t.themes ?? []).map((th) => th.id));
  const hus = new Map();
  let checks = 0;
  for (const it of t.items ?? []) {
    if (!it.id || !it.hu || !it.ua || !it.theme) err(`${tag}: item missing fields: ${JSON.stringify(it)}`);
    if (pids.has(it.id)) err(`${tag}: duplicate id ${it.id}`);
    pids.add(it.id);
    if (!it.id?.startsWith(t.id + "-")) err(`${tag}/${it.id}: id must start with "${t.id}-"`);
    if (!themes.has(it.theme)) err(`${tag}/${it.id}: unknown theme "${it.theme}"`);
    if (it.level !== 1 && it.level !== 2) err(`${tag}/${it.id}: level must be 1 or 2`);
    if (it.level === 1 && (!it.example?.hu || !it.example?.ua)) err(`${tag}/${it.id}: a word needs an example (hu + ua)`);
    if (it.example && (/\s$/.test(it.example.hu) || !/[.!?]$/.test(it.example.hu))) err(`${tag}/${it.id}: example must end with . ! or ?`);
    const k = it.hu.toLowerCase();
    if (hus.has(k) && hus.get(k) !== it.level) warn(`${tag}/${it.id}: "${it.hu}" also at level ${hus.get(k)}`);
    else if (hus.has(k)) err(`${tag}/${it.id}: duplicate hu "${it.hu}"`);
    hus.set(k, it.level);
    if (it.check) checks++;
  }
  for (const d of t.dialogues ?? []) {
    if (!d.id?.startsWith(t.id + "-d") || pids.has(d.id)) err(`${tag} dialogues: bad or duplicate id ${d.id}`);
    pids.add(d.id);
    if (d.level !== 3 || !d.title) err(`${tag} dialogues/${d.id}: level 3 and title required`);
    if (!Array.isArray(d.lines) || d.lines.length < 3 || d.lines.length > 8) err(`${tag} dialogues/${d.id}: 3–8 lines`);
    for (const l of d.lines ?? []) if (!l.who || !l.hu || !l.ua) err(`${tag} dialogues/${d.id}: line needs who, hu, ua`);
    const q = d.question;
    if (!q?.q || !Array.isArray(q.options) || q.options.length < 2 || !(q.answer >= 0 && q.answer < q.options.length)) err(`${tag} dialogues/${d.id}: bad question`);
    if (q && new Set(q.options).size !== q.options.length) err(`${tag} dialogues/${d.id}: duplicate options`);
    if (d.check) checks++;
  }
  for (const x of t.texts ?? []) {
    if (!x.id?.startsWith(t.id + "-t") || pids.has(x.id)) err(`${tag} texts: bad or duplicate id ${x.id}`);
    pids.add(x.id);
    if (x.level !== 3 || !x.title || !x.hu || !x.ua) err(`${tag} texts/${x.id}: level 3, title, hu, ua required`);
    if (x.hu && x.ua && x.hu.split(/\n+/).length !== x.ua.split(/\n+/).length) err(`${tag} texts/${x.id}: hu and ua must have the same number of paragraphs`);
    if (!Array.isArray(x.questions) || x.questions.length < 2 || x.questions.length > 4) err(`${tag} texts/${x.id}: 2–4 questions`);
    for (const q of x.questions ?? []) {
      if (!q.q || !Array.isArray(q.options) || q.options.length < 2 || !(q.answer >= 0 && q.answer < q.options.length)) err(`${tag} texts/${x.id}: bad question`);
      if (new Set(q.options).size !== q.options.length) err(`${tag} texts/${x.id}: duplicate options`);
    }
    if (x.check) checks++;
  }
  const words = (t.items ?? []).filter((i) => i.level === 1).length;
  console.log(`✓ ${tag}: ${words} words, ${(t.items ?? []).length - words} phrases, ${(t.dialogues ?? []).length} dialogues, ${(t.texts ?? []).length} texts${checks ? `, ⚠ ${checks} to check` : ""}`);
}

// Suffix notes (content/suffix-notes.json, lib/suffixnotes.ts): every pattern has one, ids exist.
{
  const sn = JSON.parse(readFileSync(new URL("../content/suffix-notes.json", import.meta.url), "utf8"));
  const pids = new Set(packs.flatMap(({ pack }) => (pack.patterns ?? []).map((p) => p.id)));
  for (const [id, n] of Object.entries(sn.notes ?? {})) {
    if (!pids.has(id)) err(`suffix-notes: unknown pattern ${id}`);
    if (!Array.isArray(n.text) || !n.text.length || n.text.some((t) => typeof t !== "string" || !t)) err(`suffix-notes/${id}: text must be a list of lines`);
    for (const e of n.examples ?? []) if (!e.hu || !e.ua) err(`suffix-notes/${id}: example needs hu and ua`);
    if (n.persons && (n.persons.length !== 6 || n.persons.some(([hu, ua]) => hu?.split("|").length !== 2 || !ua))) err(`suffix-notes/${id}: persons needs six ["stem|ending", ua] rows`);
  }
  for (const id of pids) if (!sn.notes?.[id]) warn(`suffix-notes: no note for ${id}`);
  for (const f of sn.families ?? []) for (const r of f.rows) for (const [id] of r.cells) if (!pids.has(id)) err(`suffix-notes/${f.id}: unknown pattern ${id}`);
  console.log(`✓ suffix-notes.json: ${Object.keys(sn.notes ?? {}).length} notes, ${(sn.families ?? []).length} family`);
}

// Mood hints (content/mood-hints.json, lib/moodhints.ts): each verb sentence really holds a form of its mood.
{
  const conj = await loadLib("src/lib/conj.ts");
  const mh = JSON.parse(readFileSync(new URL("../content/mood-hints.json", import.meta.url), "utf8"));
  const byHu = new Map(packs.flatMap(({ pack }) => pack.items.filter((it) => it.pos === "verb").map((it) => [it.hu, it])));
  const words = (s) => s.toLowerCase().match(/\p{L}+/gu) ?? [];
  for (const m of ["pot", "imp", "cond"]) {
    const h = mh.moods?.[m];
    if (!h?.when || !h.uses?.length || h.uses.some((u) => !u.use || !u.hu || !u.ua)) err(`mood-hints/${m}: needs when and uses with use, hu, ua`);
    for (const [hu, v] of Object.entries(mh.verbs ?? {})) {
      const it = byHu.get(hu) ?? (conj.IRREGULAR_BASES.includes(hu) ? { hu, pos: "verb" } : null);
      if (!it) { if (m === "pot") err(`mood-hints: unknown verb ${hu}`); continue; }
      if (!v[m]?.hu || !v[m]?.ua) { err(`mood-hints/${hu}: ${m} needs hu and ua`); continue; }
      const has = new Set(words(v[m].hu));
      const ok = conj.PERSONS.some((person) => [false, true].some((def) => { const f = conj.conjugate(it, { tense: m, def, person }); return f && words(f).every((w) => has.has(w)); }));
      if (!ok) err(`mood-hints/${hu}: no ${m} form in "${v[m].hu}"`);
    }
  }
  console.log(`✓ mood-hints.json: ${Object.keys(mh.verbs ?? {}).length} verbs`);
}

// Guide (content/guide.json, lib/guide.ts): verb cards per view, irregular verbs the model knows, specifics, terms.
{
  const g = JSON.parse(readFileSync(new URL("../content/guide.json", import.meta.url), "utf8"));
  const conj = await loadLib("src/lib/conj.ts");
  const VIEWS = ["basics", "pres", "past", "fut", "pot", "imp", "cond"];
  const seen = new Set();
  for (const c of g.conjugation ?? []) {
    const tag = `guide/conjugation/${c.id}`;
    if (!c.id || seen.has(c.id)) err(`${tag}: missing or duplicate id`);
    seen.add(c.id);
    if (!VIEWS.includes(c.view)) err(`${tag}: view must be one of ${VIEWS.join(", ")}`);
    if (!c.title || !c.lead) err(`${tag}: needs title and lead`);
    if (c.points && (!Array.isArray(c.points) || c.points.some((p) => typeof p !== "string" || !p))) err(`${tag}: points must be a list of lines`);
    if (c.table && (!c.table.head?.length || c.table.rows?.some((r) => r.length !== c.table.head.length))) err(`${tag}: every table row needs as many cells as the head`);
  }
  for (const v of VIEWS) if (!(g.conjugation ?? []).some((c) => c.view === v)) warn(`guide: no card for the verb view ${v}`);
  const fam = g.irregular?.families ?? [];
  const verbs = fam.flatMap((f) => f.verbs ?? []);
  for (const f of fam) if (!f.title || !f.text || !f.verbs?.length) err(`guide/irregular: family needs title, text and verbs`);
  for (const v of verbs) {
    if (!conj.IRREGULAR_BASES.includes(v)) err(`guide/irregular: ${v} is not an irregular verb in lib/conj.ts`);
    if (!g.irregular.tips?.[v]) warn(`guide/irregular: no tip for ${v}`);
  }
  for (const b of conj.IRREGULAR_BASES) if (!verbs.includes(b)) warn(`guide/irregular: ${b} (lib/conj.ts) is not in any family`);
  const sids = new Set();
  for (const s of g.specifics ?? []) {
    if (!s.id || sids.has(s.id) || !s.title || !s.text) err(`guide/specifics/${s.id}: needs a unique id, title and text`);
    sids.add(s.id);
    for (const e of s.examples ?? []) if (!e.hu || !e.ua) err(`guide/specifics/${s.id}: example needs hu and ua`);
  }
  const tids = new Set();
  for (const t of g.terms ?? []) {
    if (!t.term || tids.has(t.term) || !t.def) err(`guide/terms/${t.term}: needs a unique term and def`);
    tids.add(t.term);
    for (const e of t.examples ?? []) if (!e.hu || !e.ua) err(`guide/terms/${t.term}: example needs hu and ua`);
  }
  console.log(`✓ guide.json: ${(g.conjugation ?? []).length} verb cards, ${verbs.length} irregular verbs, ${sids.size} specifics, ${tids.size} terms`);
}

if (warnings) console.warn(`${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
