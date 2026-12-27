import { analyse, condParts, conjugate, hasImperative, impParts, impStemInfo, isRare, isTransitive, isTwinSlot, personsOf, personTenseUa, presPastTwin, PRONOUN, PRONOUN_UA, slotsFor, splitPrefix, tenseLabel, type ImpParts, type Person, type Slot, type Tense } from "./conj";
import { finalConsonant } from "./harmony";
import type { Item } from "./types";

/**
 * "Чому так?" in the conjugation drill: a short explanation generated from
 * the same model that builds the forms, so it always matches the answer.
 *  - why: how this tense or mood is built, the parts of this very form
 *    (szerethetitek = szeret + het + itek; ért + j + ük → értsük and why t + j
 *    gives ts here; értenénk = ért + e + né + nk), and why this conjugation —
 *    the object is definite, indefinite or absent, or the form is the same in both;
 *  - whyNot: for a wrong answer that is another form of the same verb, whose
 *    form it is and what differs (person, conjugation, tense).
 */
export interface ConjExplanation {
  why: string[];
  whyNot: string[];
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** First parts that are words, not prefixes: lakj jól!, együtt fogunk működni. */
const WORD_FIRST = new Set(["jól", "együtt"]);
const SIBILANTS = ["sz", "zs", "dz", "s", "z"];

/**
 * A form cut into its parts where the model makes that safe: -hat/-het
 * (stem + hat/het + ending), the present (stem + ending) and the past
 * (stem + t/tt/ott + ending) of regular verbs. Null where a cut would be a
 * guess: irregular verbs, overridden forms, a j merged into a sibilant (olvassa).
 */
export function splitForm(item: Item, slot: Slot, form: string): { kind: "pot" | "pres" | "past"; parts: string[] } | null {
  if (!form || form.includes(" ")) return null;
  if (slot.tense === "pot") {
    const pot = conjugate(item, { tense: "pot", def: false, person: "3sg" }); // the -hat/-het stem: szerethet, ehet
    if (!pot || pot.length < 4 || !form.startsWith(pot)) return null;
    return { kind: "pot", parts: [pot.slice(0, -3), pot.slice(-3), form.slice(pot.length)] };
  }
  const P = analyse(item);
  const forms = item.conj?.forms;
  if (P.irregular || (forms && Object.keys(forms).some((k) => k.startsWith(`${slot.tense}.`)))) return null;
  if (slot.tense === "pres") {
    const s = [P.prefix + P.vstem, P.prefix + P.stem].sort((a, b) => b.length - a.length).find((x) => form.startsWith(x));
    if (!s) return null;
    const rest = form.slice(s.length);
    const sib = SIBILANTS.find((c) => s.endsWith(c));
    if (slot.def && sib && rest.startsWith(sib[sib.length - 1])) return null; // olvas + ja → olvassa
    return { kind: "pres", parts: [s, rest] };
  }
  if (slot.tense === "past") {
    for (const s of [P.prefix + P.pastStem, P.prefix + (item.conj?.pastStem ?? P.vstem)]) {
      if (!form.startsWith(s)) continue;
      const m = form.slice(s.length).match(/^([aeoö]?tt|t)(.*)$/);
      if (m) return { kind: "past", parts: [s, m[1], m[2]] };
    }
  }
  return null;
}

/** «Будова» line: the form's parts in words and a tt that is not the past marker. */
function partsLine(item: Item, slot: Slot, form: string): string | null {
  const sp = splitForm(item, slot, form);
  if (!sp) return null;
  const who = `«${PRONOUN[slot.person]}»`;
  const conj = conjName(item, slot, form);
  const [a, b, c] = sp.parts;
  let text: string;
  if (sp.kind === "pot") text = `Будова: ${form} = ${a} + ${b}${c ? ` + ${c}` : ""} — основа, -${b} («може, можна») і ${c ? `закінчення ${conj}для ${who}` : `нульове закінчення, як ${who} у теперішньому`}.`;
  else if (sp.kind === "pres") text = `Будова: ${form} = ${a}${b ? ` + ${b}` : ""} — основа${b ? ` і закінчення ${conj}для ${who}` : ` з нульовим закінченням (${who})`}.`;
  else text = `Будова: ${form} = ${a} + ${b}${c ? ` + ${c}` : ""} — основа, -${b}- (знак минулого часу)${c ? ` і закінчення ${conj}для ${who}` : ""}.`;
  // A tt that is not the past marker: the t of the stem or of -het meets the t of the ending.
  const before = sp.kind === "pot" ? b : sp.kind === "pres" ? a : "";
  const ending = sp.kind === "pot" ? c : sp.kind === "pres" ? b : "";
  if (before.endsWith("t") && ending?.startsWith("t")) text += ` Подвійне tt тут — кінцеве t ${sp.kind === "pot" ? `від -${b}` : "основи"} плюс t закінчення, а не знак минулого часу.`;
  if (sp.kind === "pot" && slot.person === "2pl" && !slot.def && form.endsWith("hettek")) text += ` Та сама форма буває й минулим часом від -het для «ők» («вони могли …»); у тренажері минулого від -hat/-het нема, тож тут це «ti».`;
  return text;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const VOWELS = "aáeéiíoóöőuúüű";
const who = (slot: Slot) => `«${PRONOUN[slot.person]}»`;
/** "означеної відміни " for a transitive verb, unless the form is the same in both conjugations. */
function conjName(item: Item, slot: Slot, form: string): string {
  if (!isTransitive(item) || same(conjugate(item, { ...slot, def: !slot.def }), form)) return "";
  return `${slot.def ? "означеної" : "неозначеної"} відміни `;
}
/** "a, b і c". */
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} і ${xs.at(-1)}`);

/** Other verbs whose -j joins the same way, for "Так само …" (never the verb itself). */
const IMP_LIKE: Record<string, [string, string][]> = {
  tLong: [["tart", "tarts"], ["tanít", "taníts"], ["segít", "segíts"]],
  tShort: [["fizet", "fizess"], ["nyit", "nyiss"], ["szeret", "szeress"]],
  s: [["olvas", "olvass"], ["keres", "keress"]],
  sz: [["úsz", "ússz"], ["játsz", "játssz"]],
  z: [["néz", "nézz"], ["főz", "főzz"]],
  sibT: [["fest", "fess"], ["választ", "válassz"]],
};
function alsoLike(key: string, own: string): string {
  const like = (IMP_LIKE[key] ?? []).filter(([s]) => s !== own).slice(0, 2);
  return like.length ? ` Так само ${like.map(([s, j]) => `${s} → ${j}`).join(", ")}.` : "";
}
const doubledName = (c: string) => `${c} подвоюється${c.length === 2 ? ` (${c[0] + c})` : ""}`;

/** How -j met the end of the stem: ért + j → érts, and why. Nothing to say when it is simply added (várj). */
function impJoinLine(x: ImpParts): string | null {
  const S = x.stem, J = x.j;
  switch (x.join) {
    case "plain":
      return null;
    case "override":
      return `${J} — виняток: за загальним правилом з ${S} + j вийшло б ${impStemInfo(x.stem).j}. Цю основу наказового треба запамʼятати.`;
    case "tLong": {
      const before = x.stem.slice(0, -1);
      const v = before.at(-1) ?? "";
      const pc = finalConsonant(before);
      const after = VOWELS.includes(v) ? `довгої голосної ${v}` : pc === "j" ? "j основи" : `приголосного ${pc}`; // gyűjt: two different j
      return `${S} + j → ${J}: після ${after} t лишається, а j пишеться як s (ts вимовляється як «ч»).${alsoLike("tLong", x.stem)}`;
    }
    case "tShort":
      return `${S} + j → ${J}: після короткої голосної ${x.stem.slice(0, -1).at(-1)} t і j разом дають ss.${alsoLike("tShort", x.stem)}`;
    case "sibilant": {
      const c = finalConsonant(x.stem)!;
      return `${S} + j → ${J}: j уподібнюється до ${c}, тож ${doubledName(c)}.${alsoLike(c, x.stem)}`;
    }
    case "sibT": {
      const c = finalConsonant(x.stem.slice(0, -1))!;
      return `${S} + j → ${J}: t випадає, а ${doubledName(c)}.${alsoLike("sibT", x.stem)}`;
    }
  }
}

/** The imperative form in parts (ért + j + ük → értsük), how -j joined, the d-stem, the prefix after the verb, a twin present form. */
function impLines(item: Item, slot: Slot, form: string, brief: boolean): string[] {
  const x = impParts(item, slot);
  if (!x || !same(x.prefix ? `${x.word} ${x.prefix}` : x.word, form)) return [];
  const tr = isTransitive(item);
  const S = x.stem, J = x.j, W = x.word;
  const out: string[] = [];
  if (x.short) {
    // The short definite «te»: the j-stem without its j or doubling, plus d (dd after a vowel: lődd).
    const [b, d] = x.word.endsWith("dd") && x.word.slice(0, -2) === x.stem ? [x.stem, "dd"] : [x.word.slice(0, -1), "d"];
    const how =
      d === "dd" ? "після голосної d подвоюється"
      : b === x.j ? `основа наказового ${J} і d`
      : x.j === b + "j" ? `основа ${b} і d, без j`
      : `основа наказового ${J} з одним ${finalConsonant(b)} і d`;
    out.push(`Будова: ${b} + ${d} → ${W} — коротка форма для «te» в означеній відміні: ${how}.`);
  } else if (x.join === "override") {
    out.push(x.ending ? `Будова: ${J} + ${x.ending} → ${W} — основа наказового ${J} і закінчення ${conjName(item, slot, form)}для ${who(slot)}.` : `Будова: ${W} — основа наказового; для «te»${tr ? " в неозначеній відміні" : ""} закінчення нема.`);
  } else {
    out.push(x.ending ? `Будова: ${S} + j + ${x.ending} → ${W} — основа, знак наказу j і закінчення ${conjName(item, slot, form)}для ${who(slot)}.` : `Будова: ${S} + j → ${W} — основа і знак наказу j; для «te»${tr ? " в неозначеній відміні" : ""} закінчення нема.`);
  }
  if (brief) return out;
  const join = impJoinLine(x);
  if (join) out.push(join);
  if (x.dStem) {
    const P = analyse(item);
    const ps = !P.prefix && x.prefix && P.stem.startsWith(x.prefix) ? P.stem.slice(x.prefix.length) : P.stem;
    const tense = (t: Tense) => conjugate(item, { tense: t, def: false, person: "3sg" });
    out.push(`${item.hu}: наказовий будується від основи ${x.stem} — як минулий час (${tense("past")}), а не від ${ps} (${tense("pres")}).`);
  }
  if (x.prefix) out.push(`${WORD_FIRST.has(x.prefix) ? "Перша частина" : "Префікс"} ${x.prefix} у наказовому стає після дієслова: ${form}.`);
  if (same(conjugate(item, { ...slot, tense: "pres" }), form)) out.push(`Таку саму форму має й теперішній час для ${who(slot)}; наказ це чи ні, видно з речення.`);
  return out;
}

/** The conditional form in parts (értenénk = ért + e + né + nk), why the linking vowel, the d-stem, the 3sg pair. */
function condLines(item: Item, slot: Slot, form: string, brief: boolean): string[] {
  const P = analyse(item);
  const tr = isTransitive(item);
  let S: string, link = "", marker: string, ending: string;
  const x = P.irregular ? null : condParts(item, slot);
  if (P.irregular) {
    // The nine irregular verbs build it on the infinitive without -ni: en + né + k → ennék.
    S = P.prefix + P.base.slice(0, -2);
    const rest = form.slice(S.length);
    if (!form.startsWith(S) || !/^n[aeáé]/.test(rest)) return [];
    marker = rest.slice(0, 2);
    ending = rest.slice(2);
  } else {
    if (!x || !same(x.prefix + x.word, form)) return [];
    S = x.prefix + x.stem;
    ({ link, marker, ending } = x);
  }
  const pieces = ["основа", ...(link ? [`сполучна голосна ${link}`] : []), `${marker} (знак умовного способу)`, ...(ending ? [`закінчення ${conjName(item, slot, form)}для ${who(slot)}`] : [])];
  const none = ending ? "" : `; для «ő»${tr ? ` в ${slot.def ? "означеній" : "неозначеній"} відміні` : ""} окремого закінчення нема`;
  const out = [`Будова: ${form} = ${[S, link, marker, ending].filter(Boolean).join(" + ")} — ${list(pieces)}${none}.`];
  if (brief) return out;
  if (P.irregular) out.push(`${item.hu} — неправильне дієслово, але умовний у нього правильний: основа — інфінітив без -ni (${S}).`);
  if (x?.linkWhy) {
    // The same vowel in the present (értesz, értenek); after a sibilant the «te» form has its own -ol/-el (edzel), so only «ők».
    const sib = SIBILANTS.includes(finalConsonant(x.stem) ?? "");
    const pres = ((sib ? ["3pl"] : ["2sg", "3pl"]) as Person[]).filter((p) => personsOf(item).includes(p)).map((person) => conjugate(item, { tense: "pres", def: false, person })).filter((f) => f.startsWith(S + link));
    const like = pres.length ? ` Та сама ${link} є в теперішньому: ${pres.join(", ")}.` : "";
    if (x.linkWhy === "cluster") {
      const c1 = finalConsonant(x.stem)!;
      const c0 = finalConsonant(x.stem.slice(0, -c1.length));
      out.push(c0 ? `Сполучна голосна ${link}: основа закінчується двома приголосними (${c0 + c1}), і без неї збіглися б три (${c0 + c1}n).${like}` : `Сполучна голосна ${link}: основа закінчується на ${c1}, а воно звучить як подвоєне.${like}`);
    } else out.push(`Сполучна голосна ${link}: так буває після t, перед яким довга голосна (${x.stem.slice(0, -1).at(-1)}).${like}`);
  }
  if (x?.dStem) {
    const tense = (t: Tense) => conjugate(item, { tense: t, def: false, person: "3sg" });
    out.push(`${item.hu}: умовний будується від основи ${S} — як минулий час (${tense("past")}), а не від ${x.prefix + P.stem} (${tense("pres")}).`);
  }
  if (tr && slot.person === "3sg") {
    const other = conjugate(item, { ...slot, def: !slot.def });
    if (other && !same(other, form)) out.push(`${slot.def ? "Довге" : "Коротке"} ${marker.slice(1)} відрізняє цю форму від ${slot.def ? "неозначеної" : "означеної"} ${other}.`);
  }
  if (!slot.def && slot.person === "1sg") {
    const te = conjugate(item, { tense: "cond", def: false, person: "2sg" });
    if (te.includes("ná")) out.push(`Для «én»${tr ? " у неозначеній відміні" : ""} завжди né, навіть у слові із задніми голосними: ${form}, але ${te}.`);
  }
  return out;
}

/** «Будова» and the lines that explain this very form; `brief` (for a wrong answer) keeps only «Будова». */
function partsLines(item: Item, slot: Slot, form: string, brief = false): string[] {
  if (slot.tense === "imp") return impLines(item, slot, form, brief);
  if (slot.tense === "cond") return condLines(item, slot, form, brief);
  const out: string[] = [];
  const line = partsLine(item, slot, form);
  if (line) out.push(line);
  else out.push(...meltLines(item, slot, form, brief));
  if (!brief) out.push(...stemNotes(item, slot, form));
  const pre = splitPrefix(item.hu)[0];
  if (!brief && slot.tense === "fut" && pre) out.push(`${WORD_FIRST.has(pre) ? "Перша частина" : "Префікс"} ${pre} відходить від дієслова й стає перед fog: ${form}.`);
  // mentek, szerettek: «ti» now and «ők» in the past are one word, in irregular verbs too.
  // A wrong answer gets a line aimed at the asked person instead (explainConj).
  const twin = presPastTwin(item);
  if (!brief && twin && isTwinSlot(slot) && same(twin, form))
    out.push(
      slot.tense === "pres"
        ? `${form} — та сама форма й у минулому часі для «ők» («вони …» у минулому); що саме, видно з особи.`
        : `${form} — та сама форма й у теперішньому часі для «ti» («ви …» зараз); що саме, видно з особи.`,
    );
  // kérjük, tanulja: the same word is also the imperative.
  if (!brief && slot.tense === "pres" && hasImperative(item) && same(conjugate(item, { ...slot, tense: "imp" }), form))
    out.push(`Таку саму форму має й наказовий спосіб для ${who(slot)} (${personTenseUa(slot.person, "imp")}); що саме, видно з речення.`);
  return out;
}

/** olvas + ja → olvassa: the definite present of a stem in s, sz, z, where j melts into the sibilant. */
function meltLines(item: Item, slot: Slot, form: string, brief: boolean): string[] {
  const P = analyse(item);
  if (P.irregular || !slot.def || slot.tense !== "pres") return [];
  const S = P.prefix + P.stem;
  const c = finalConsonant(S);
  if (!c || !SIBILANTS.includes(c)) return [];
  const twice = c.length === 2 ? c[0] + c : c + c;
  const head = S.slice(0, -c.length) + twice;
  if (!form.startsWith(head)) return [];
  const ending = "j" + form.slice(head.length);
  const out = [`Будова: ${S} + ${ending} → ${form} — основа і закінчення ${conjName(item, slot, form)}для ${who(slot)}.`];
  if (!brief) out.push(`j уподібнюється до ${c}, тож ${doubledName(c)}.`);
  return out;
}

/** What is not a plain «stem + ending» in a regular present or past form: a dropped vowel, a linking vowel, -ol after a sibilant, -ott. */
function stemNotes(item: Item, slot: Slot, form: string): string[] {
  const P = analyse(item);
  if (P.irregular || (slot.tense !== "pres" && slot.tense !== "past")) return [];
  const sp = splitForm(item, slot, form);
  if (!sp) return [];
  const out: string[] = [];
  const [stem, a, b] = sp.parts;
  const full = P.prefix + P.stem;
  const c = finalConsonant(stem) ?? "";
  if (P.vstem !== P.stem && stem === P.prefix + P.vstem) {
    // érez → érz-ek; nő → növ-ök gains a v; emlékez → emléksz-em changes the consonant.
    out.push(
      stem.length < full.length
        ? `В основі ${full} голосна випадає перед закінченням на голосну: ${full} → ${stem}.`
        : stem.startsWith(full)
          ? `Перед закінченням на голосну в основі зʼявляється ${stem.slice(full.length)}: ${full} → ${stem}.`
          : `Перед закінченням на голосну основа інша: ${full} → ${stem}.`,
    );
  }
  if (slot.tense === "pres" && !slot.def && slot.person === "2sg" && /^[oeö]l$/.test(a)) out.push(`Після ${c} закінчення «te» — -${a}, а не -sz.`);
  else if (slot.tense === "pres" && !slot.def && ((slot.person === "2sg" && /^[ae]sz$/.test(a)) || (slot.person === "3pl" && /^[ae]n[ae]k$/.test(a)) || (slot.person === "2pl" && /^[oeö]t[oeö]k$/.test(a)))) {
    const c0 = finalConsonant(stem.slice(0, -c.length)) ?? "";
    out.push(
      c === "t" && !c0
        ? `Голосна ${a[0]} на початку закінчення сполучна: так буває після t, перед яким довга голосна.`
        : c0
          ? `Голосна ${a[0]} на початку закінчення сполучна: основа закінчується двома приголосними (${c0 + c}).`
          : `Голосна ${a[0]} на початку закінчення сполучна: ${c} наприкінці основи звучить як подвоєне.`,
    );
  }
  if (slot.tense === "past" && P.group !== "t" && P.group !== "tt" && !item.conj?.persons) {
    const he = conjugate(item, { tense: "past", def: false, person: "3sg" });
    const me = conjugate(item, { tense: "past", def: false, person: "1sg" });
    const v = he.slice(0, -2).at(-1);
    if (P.group === "ott" && he !== me && he.endsWith("tt"))
      out.push(form === he ? `Голосна ${v} перед tt є лише в цій формі: ${he}, але ${me}.` : `Лише «ő»${isTransitive(item) ? " в неозначеній відміні" : ""} має голосну перед tt: ${he}, але ${me}.`);
    if (P.group === "full" && b !== undefined && /^[oeö]tt$/.test(a)) out.push(`Голосна ${a[0]} перед tt у цього дієслова є в усіх особах: ${me}, ${he}.`);
  }
  return out;
}

function tenseRule(item: Item, tense: Tense, def: boolean, specific: boolean): string | string[] {
  const f = (person: Person) => conjugate(item, { tense, def, person });
  // A verb said only of things and events (történik, havazik) has no «én» and «te» to show.
  const only3 = !!item.conj?.persons;
  const ex = (only3 ? personsOf(item) : ((tense === "imp" ? ["2sg", "3sg"] : ["1sg", "3sg"]) as Person[])).filter((person) => !isRare(item, { tense, def, person })).map(f).join(", ");
  // The nine irregular verbs (enni, menni…) do not follow the rule except in the future, with -hat/-het and in the conditional.
  if (analyse(item).irregular && tense !== "fut" && tense !== "pot" && !(tense === "cond" && specific))
    return `${cap(tenseLabel(tense))}: ${item.hu} — неправильне дієслово, його форми треба запамʼятати (${ex}).`;
  switch (tense) {
    case "pres":
      return `Теперішній час: основа + особове закінчення за гармонією голосних (${ex}).${item.conj?.ik && !def ? ` Це -ik дієслово: у «ő» закінчення -ik${only3 ? "" : ", у «én» часто -m"}.` : ""}`;
    case "past":
      return `Минулий час: основа + знак минулого часу (-t, -tt або -ott, -ett, -ött) + особове закінчення (${ex}).`;
    case "fut":
      return `Майбутній час: змінюється лише fog, а дієслово лишається в інфінітиві (${ex}).`;
    case "pot":
      // Ukrainian «можу» covers permission, possibility and ability; -hat/-het is only the first two.
      return [
        `-hat/-het: основа + -hat/-het + закінчення теперішнього часу (${ex}).`,
        "Українське «можу» має три значення, а -hat/-het передає два з них: дозвіл, «можна» (Kérhetek egy kávét? — Можна мені каву?), і можливість, «може статися» (Késhet a busz. — Автобус може запізнитися).",
        "Третє значення, вміння («я вмію, я в змозі»), передає не -hat/-het, а tudni + інфінітив: Tudok úszni. — Я вмію плавати. Порівняй: Úszhatok? — Можна мені поплавати?",
      ];
    case "imp":
      // With the parts of this very form the general list of assimilations is not needed.
      return specific
        ? "Наказовий спосіб: основа + j (знак наказу) + закінчення."
        : `Наказовий спосіб: основа + -j- + закінчення (${ex}). Після s, sz, z, t приголосний зливається з -j- (olvass, nézz, fizess), а відокремлюваний префікс стає після дієслова (nézd meg).`;
    case "cond":
      return specific ? "Умовний спосіб: основа + na/ne або ná/né (знак умовного способу) + закінчення." : `Умовний спосіб: основа + -n- + закінчення (${ex}).`;
  }
}

function defReason(item: Item, def: boolean, shared: boolean, synthetic: boolean, correct: string): string {
  if (!isTransitive(item)) return "Це дієслово не має прямого обʼєкта, тож у нього лише неозначена відміна.";
  if (shared) return `Тут означена й неозначена форми однакові: ${correct}.`;
  if (def)
    return synthetic
      ? "Обʼєкт azt («те, це») конкретний, тому означена відміна."
      : "Означена відміна: обʼєкт конкретний — з артиклем a/az, вказівний (azt, ezt), власна назва чи «мій, твій…» (a könyvemet). Обʼєкта може й не бути в реченні, коли мається на увазі «це» (Nem tudom. — «Не знаю цього»); обʼєктом буває й ціле речення: Remélem, (hogy) sikerül.";
  return synthetic
    ? "Обʼєкт valamit («щось») невизначений, тому неозначена відміна."
    : "Неозначена відміна: обʼєкт невизначений (egy könyvet, valamit, слово без артикля) або його немає. «Мене, тебе, нас, вас» (engem, téged, minket, titeket) теж беруть неозначену, навіть коли їх не названо: Meggyőztél. — «Ти мене переконав». Лише «я — тебе» має своє закінчення: látlak.";
}

/** The slot of the verb that a wrong answer stands for: the one closest to the asked slot. */
export function slotOfForm(item: Item, form: string, asked: Slot): Slot | undefined {
  const diff = (s: Slot) => Number(s.tense !== asked.tense) + Number(s.def !== asked.def) + Number(s.person !== asked.person);
  return slotsFor(item)
    .filter((s) => {
      const f = conjugate(item, s);
      return !!f && same(f, form);
    })
    .sort((a, b) => diff(a) - diff(b) || Number(b.tense === asked.tense) - Number(a.tense === asked.tense))[0];
}

export function explainConj(item: Item, asked: Slot, opts: { correct: string; wrong?: string | null; synthetic: boolean }): ConjExplanation {
  const { correct, wrong, synthetic } = opts;
  const tr = isTransitive(item);
  const shared = tr && conjugate(item, { ...asked, def: !asked.def }) === correct;
  // Formation first, then the parts of this very form, the reason for the conjugation, and the rest of the rule.
  const parts = partsLines(item, asked, correct);
  const rule = [tenseRule(item, asked.tense, asked.def, parts.length > 0)].flat();
  const why = [rule[0], ...parts, defReason(item, asked.def, shared, synthetic, correct), ...rule.slice(1)];
  const whyNot: string[] = [];
  if (wrong && !same(wrong, correct)) {
    const ws = slotOfForm(item, wrong, asked);
    if (!ws) whyNot.push(`${wrong} — це не форма дієслова ${item.hu}.`);
    else {
      whyNot.push(...partsLines(item, ws, wrong, true));
      if (ws.tense !== asked.tense) whyNot.push(`${wrong} — ${tenseLabel(ws.tense)}, а тут — ${tenseLabel(asked.tense)}.`);
      // When the asked form is the same in both conjugations, the conjugation is not what went wrong.
      if (ws.def !== asked.def && !shared)
        whyNot.push(
          ws.def
            ? `${wrong} — означена відміна. Її беруть із конкретним обʼєктом: ${wrong} azt.`
            : `${wrong} — неозначена відміна. Вона для невизначеного обʼєкта (${wrong} valamit) або коли обʼєкта немає.`,
        );
      if (ws.person !== asked.person)
        whyNot.push(`${wrong} — форма для «${PRONOUN[ws.person]}» (${PRONOUN_UA[ws.person]}), а тут «${PRONOUN[asked.person]}» (${PRONOUN_UA[asked.person]}).`);
      // mentek for «ti» in the past: the word is «ti» too, but in the present (and «ők» the other way round).
      if (isTwinSlot(ws) && same(presPastTwin(item) ?? "", wrong)) {
        const other: Slot = ws.tense === "pres" ? { tense: "past", def: false, person: "3pl" } : { tense: "pres", def: false, person: "2pl" };
        if (other.person === asked.person && other.tense !== asked.tense)
          whyNot.push(`Для «${PRONOUN[asked.person]}» ${wrong} — ${tenseLabel(other.tense)}, а тут ${tenseLabel(asked.tense)}: ${correct}.`);
      }
    }
  }
  return { why, whyNot };
}
