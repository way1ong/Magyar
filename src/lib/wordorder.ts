import { allItems } from "./content";
import { conjugate, isConjugable, PRONOUN_UA, slotsFor, splitPrefix, type Slot } from "./conj";
import { guessHarmony } from "./harmony";
import type { Item } from "./types";

/**
 * Word-order notes for the "Речення" drill: find the verb of the sentence and
 * say why the words stand where they do — "Дієслово — kérek (kérni, просити).
 * Прохання так і починають: спершу дієслово, потім те, що просять." — instead
 * of one generic rule that may not fit (a verb-first request has no topic or
 * focus to speak of). The verb is found with the conjugation model over every
 * course verb, plus lenni, kell and the verbs example sentences use without a
 * card of their own. What stands right before the verb decides the note: a
 * question word, nem/ne, a prefix of an infinitive, the topic (who or what the
 * sentence is about) or the stressed word, which pushes a prefix after the
 * verb. Sentences without a verb get the reason (van is not said with an
 * adjective, a wish in the accusative, a short answer) and the order of what
 * is there: the predicate first or the subject first, a postposition after its
 * noun, a signature with the family name first.
 */

/** One way a word can be a verb. */
interface Hit {
  /** Infinitive (kérni, lefeküdni) or the word itself for kell / nincs / tilos. */
  verb: string;
  /** Short Ukrainian gloss. */
  ua: string;
  /** Finite form; undefined for an infinitive. */
  slot?: Slot;
  /** The separable prefix that stands apart from this form: fekszem … le, menj el. */
  prefix?: string;
  /** The separable prefix written together with this form: elmegyek, megnézem. */
  attached?: string;
  /** Not a verb but a word with an infinitive: tilos belépni — «заходити заборонено». */
  pred?: boolean;
}

type VerbSource = Pick<Item, "hu" | "ua"> & Partial<Pick<Item, "harmony" | "conj">>;

/** Verbs the course has no card for but example sentences use. */
const EXTRA_VERBS: VerbSource[] = [
  { hu: "lenni", ua: "бути", harmony: "front" },
  { hu: "akarni", ua: "хотіти", harmony: "back", conj: { tr: true } },
  { hu: "vinni", ua: "нести, везти", harmony: "front" },
  { hu: "tenni", ua: "класти, робити", harmony: "front" },
  { hu: "hinni", ua: "вірити", harmony: "front" },
  { hu: "nőni", ua: "рости", harmony: "front_rounded", conj: { vstem: "növ" } },
  { hu: "köszönni", ua: "дякувати", harmony: "front_rounded", conj: { tr: true } },
  { hu: "kerülni", ua: "коштувати / потрапляти", harmony: "front_rounded", conj: { tr: true } },
  { hu: "készülni", ua: "готуватися / виготовлятися", harmony: "front_rounded", conj: {} },
  { hu: "kezdődni", ua: "починатися", harmony: "front_rounded", conj: { ik: true } },
  { hu: "veszteni", ua: "втрачати / програвати", harmony: "front", conj: { tr: true } },
  { hu: "látszani", ua: "виднітися", harmony: "back", conj: { ik: true } },
  { hu: "szerepelni", ua: "бути вказаним", harmony: "front", conj: {} },
  { hu: "járni", ua: "ходити / належати", harmony: "back", conj: { tr: true } },
  { hu: "ásni", ua: "копати", harmony: "back", conj: { tr: true } },
  { hu: "nyúlni", ua: "торкатися", harmony: "back", conj: {} },
  { hu: "szólni", ua: "сказати, повідомити", harmony: "back", conj: {} },
  { hu: "vigyázni", ua: "берегтися", harmony: "back", conj: {} },
  { hu: "hagyni", ua: "залишати", harmony: "back", conj: { tr: true } },
  { hu: "telni", ua: "минати / наповнюватися", harmony: "front", conj: {} },
  { hu: "tartalmazni", ua: "містити", harmony: "back", conj: { tr: true } },
  { hu: "lépni", ua: "ступати / входити", harmony: "front", conj: { tr: true } },
  { hu: "rozsdásodni", ua: "іржавіти", harmony: "back", conj: { ik: true } },
  { hu: "származni", ua: "походити", harmony: "back", conj: { ik: true } },
  { hu: "kapni", ua: "отримувати", harmony: "back", conj: { tr: true } },
  { hu: "védeni", ua: "захищати", harmony: "front", conj: { tr: true } },
  { hu: "szivárogni", ua: "протікати", harmony: "back", conj: {} },
  { hu: "függni", ua: "висіти / залежати", harmony: "front_rounded", conj: {} },
  { hu: "okozni", ua: "спричиняти", harmony: "back", conj: { tr: true } },
  { hu: "kívánni", ua: "бажати", harmony: "back", conj: { tr: true } },
  { hu: "ebédelni", ua: "обідати", harmony: "front", conj: {} },
  { hu: "jutni", ua: "дістатися", harmony: "back", conj: {} },
  { hu: "csúszni", ua: "ковзати", harmony: "back", conj: { ik: true } },
  { hu: "etetni", ua: "годувати", harmony: "front", conj: { tr: true } },
  { hu: "hozni", ua: "приносити", harmony: "back", conj: { tr: true } },
  { hu: "hajtani", ua: "гнати / їхати", harmony: "back", conj: { tr: true } },
  { hu: "dobni", ua: "кидати", harmony: "back", conj: { tr: true } },
  { hu: "játszani", ua: "грати", harmony: "back", conj: { ik: true } },
  { hu: "tiltani", ua: "забороняти", harmony: "back", conj: { tr: true } },
  { hu: "rendelni", ua: "замовляти / приймати (про лікаря)", harmony: "front", conj: { tr: true } },
  { hu: "kiabálni", ua: "кричати", harmony: "back", conj: {} },
  { hu: "fogadni", ua: "приймати", harmony: "back", conj: { tr: true } },
  { hu: "változtatni", ua: "змінювати", harmony: "back", conj: { tr: true } },
  { hu: "szerezni", ua: "здобувати", harmony: "front", conj: { tr: true, vstem: "szerz" } },
  { hu: "helyezni", ua: "поміщати", harmony: "front", conj: { tr: true } },
  { hu: "íratni", ua: "доручити написати", harmony: "back", conj: { tr: true } },
  { hu: "fordíttatni", ua: "доручити перекласти", harmony: "back", conj: { tr: true } },
  { hu: "takaríttatni", ua: "доручити прибрати", harmony: "back", conj: { tr: true } },
  { hu: "építtetni", ua: "доручити збудувати", harmony: "front", conj: { tr: true } },
  { hu: "íródni", ua: "писатися", harmony: "back", conj: { ik: true } },
  { hu: "mozgatni", ua: "рухати", harmony: "back", conj: { tr: true } },
  { hu: "tölteni", ua: "наповнювати", harmony: "front_rounded", conj: { tr: true } },
  { hu: "állítani", ua: "ставити / налаштовувати", harmony: "back", conj: { tr: true } },
  { hu: "igazítani", ua: "підганяти", harmony: "back", conj: { tr: true } },
  { hu: "szitálni", ua: "просіювати", harmony: "back", conj: { tr: true } },
  { hu: "haladni", ua: "рухатися", harmony: "back", conj: { past: "t" } },
  { hu: "szántani", ua: "орати", harmony: "back", conj: { tr: true } },
  { hu: "művelni", ua: "обробляти", harmony: "front", conj: { tr: true } },
  { hu: "rajzolódni", ua: "вимальовуватися", harmony: "back", conj: { ik: true } },
  { hu: "fedni", ua: "покривати", harmony: "front", conj: { tr: true } },
  { hu: "dörzsölni", ua: "терти", harmony: "front_rounded", conj: { tr: true } },
  { hu: "jelölni", ua: "позначати", harmony: "front_rounded", conj: { tr: true } },
  { hu: "zavarni", ua: "заважати", harmony: "back", conj: { tr: true } },
  { hu: "ölelni", ua: "охоплювати", harmony: "front_rounded", conj: { tr: true } },
  { hu: "számítani", ua: "вважатися / розраховувати", harmony: "back", conj: { tr: true } },
  { hu: "kötni", ua: "вʼязати / укладати", harmony: "front_rounded", conj: { tr: true } },
  { hu: "határozni", ua: "визначати", harmony: "back", conj: { tr: true } },
  { hu: "rendelkezni", ua: "мати, розпоряджатися", harmony: "front", conj: { ik: true } },
  { hu: "robbanni", ua: "вибухати", harmony: "back", conj: {} },
  { hu: "mozdítani", ua: "зрушувати", harmony: "back", conj: { tr: true } },
  { hu: "próbálni", ua: "пробувати", harmony: "back", conj: { tr: true } },
  { hu: "világítani", ua: "світити", harmony: "back", conj: { tr: true } },
  { hu: "támasztani", ua: "підпирати", harmony: "back", conj: { tr: true } },
  { hu: "nyílni", ua: "відчинятися", harmony: "back", conj: { ik: true } },
  { hu: "következni", ua: "слідувати", harmony: "front", conj: { ik: true } },
  { hu: "terjedni", ua: "поширюватися", harmony: "front", conj: { past: "t" } },
  { hu: "fröccsenni", ua: "бризкати", harmony: "front_rounded", conj: {} },
  { hu: "öblíteni", ua: "промивати", harmony: "front_rounded", conj: { tr: true } },
  { hu: "alakulni", ua: "складатися", harmony: "back", conj: {} },
  { hu: "eredni", ua: "походити", harmony: "front", conj: {} },
  { hu: "kenni", ua: "мазати", harmony: "front", conj: { tr: true } },
  { hu: "folytatni", ua: "продовжувати", harmony: "back", conj: { tr: true } },
  { hu: "bálázni", ua: "пресувати в тюки", harmony: "back", conj: { tr: true } },
  { hu: "vizsgálódni", ua: "розслідувати", harmony: "back", conj: { ik: true } },
  { hu: "akadályozni", ua: "перешкоджати", harmony: "back", conj: { tr: true } },
  { hu: "szakadni", ua: "рватися", harmony: "back", conj: { past: "t" } },
  { hu: "záródni", ua: "зачинятися", harmony: "back", conj: { ik: true } },
  { hu: "lőni", ua: "стріляти / забивати (гол)", harmony: "front_rounded", conj: { tr: true, vstem: "löv" } },
  { hu: "igazolódni", ua: "підтверджуватися", harmony: "back", conj: { ik: true } },
  { hu: "öltözni", ua: "одягатися", harmony: "front_rounded", conj: { ik: true } },
  { hu: "verni", ua: "бити / карбувати", harmony: "front", conj: { tr: true } },
  { hu: "elmenni", ua: "піти; зникнути", harmony: "front" },
];

/**
 * Glosses the course cards do not give: prefixed verbs that only examples use,
 * and wider meanings (the course teaches kiadni as «здавати в оренду», a text
 * also publishes with it).
 */
const GLOSS: Record<string, string> = {
  kiadni: "видавати; здавати в оренду", felvenni: "надягти; узяти", átmenni: "переходити; скласти (іспит)", fordulni: "повертати; звертатися", sütni: "пекти, смажити",
  felírni: "записати; виписати (ліки)", végezni: "виконувати; закінчувати", bekapcsolni: "увімкнути; пристебнути", hívni: "кликати, викликати; телефонувати",
  gyűjteni: "збирати", nyitni: "відчиняти, відкривати", elhagyni: "покинути", elveszteni: "загубити, втратити", megmutatni: "показати",
  összekeverni: "змішати; сплутати", átnézni: "оглянути, переглянути", túllépni: "перевищити", megtisztítani: "почистити", meghatározni: "визначити",
  megfogni: "схопити; стримати", megadni: "дати, вказати", lerövidíteni: "скоротити", hozzányúlni: "чіпати", felmenni: "підніматися", felforralni: "закипʼятити",
  előírni: "вимагати, приписувати", előkerülni: "знайтися", elválasztani: "відокремлювати", elvinni: "забрати, відвезти", bejárni: "обійти", összeszedni: "зібрати",
  összekötni: "зʼєднати", átszitálni: "просіяти", visszatölteni: "засипати назад", visszaadni: "віддати", túlsózni: "пересолити", ráírni: "написати на чомусь",
  rátenni: "покласти, повісити на щось", rálépni: "наступити", megíratni: "замовити (текст)", megállítani: "зупинити", megváltoztatni: "змінити",
  megteríteni: "накрити (стіл)", megtelni: "наповнитися", megpirítani: "підсмажити", megnyomni: "натиснути", meglenni: "бути готовим; знайтися", megkezdődni: "початися",
  megjönni: "прийти, приїхати", megjavíttatni: "віддати в ремонт", megindokolni: "обґрунтувати", meghámozni: "почистити (овочі)", meggyógyulni: "одужати",
  megesküdni: "присягнути", megengedni: "дозволити", megcsinálni: "зробити", megakadályozni: "запобігти", levinni: "віднести вниз", lesötétíteni: "затемнити",
  lekicsinyíteni: "зменшити", lefényképezni: "сфотографувати", lefordíttatni: "замовити переклад", lefeküdni: "лягти", leesni: "впасти", ledobni: "скинути",
  kiöblíteni: "промити", kitakaríttatni: "замовити прибирання", kiszűrni: "відфільтрувати", kiszedni: "витягти", kirajzolódni: "вимальовуватися",
  kinagyítani: "збільшити", kiemelni: "підняти, вийняти", kialakulni: "виникати, складатися", ideköltözni: "переїхати сюди", felöltözni: "одягтися",
  felölelni: "охоплювати", felépíttetni: "замовити будівництво", felszeletelni: "нарізати", felnyílni: "відчинятися (вгору)", felmérni: "оцінити, виміряти",
  elállni: "припинитися (про дощ)", elvégezni: "виконати", eltörni: "зламати", eltalálni: "влучити", elszállítani: "вивезти", elragozni: "провідміняти",
  elolvasni: "прочитати", eloltani: "загасити", elmozdítani: "зрушити", eljutni: "дістатися", elhozni: "принести", elhinni: "повірити", elfedni: "закрити, прикрити",
  belépni: "увійти", belenyúlni: "сунути руку", becsavarozni: "прикрутити", elszakadni: "порватися", feljegyezni: "записати", aláíratni: "дати на підпис",
  ledörzsölni: "стерти", kitámasztani: "підперти", eltakarni: "затуляти", elindítani: "запустити", lektoráltatni: "віддати на вичитку", rákapcsolódni: "підключитися",
  elkeríteni: "огородити", helyreállítani: "відновити", vágatni: "стригти (у когось)", fémkeresőzni: "ходити з металошукачем",
};

/** Which of a verb's meanings the clause has; the first match wins, no match keeps the general gloss. */
const SENSES: Record<string, [RegExp, string][]> = {
  tartani: [[/ig (kell )?tart|meddig/, "тривати"], [/oktatást|bejárást|megbeszélést/, "проводити"], [/./, "тримати"]],
  jelenteni: [[/^mit jelent|színesfémet/, "означати"], [/./, "повідомляти"]],
  készülni: [[/vizsgára|étel/, "готуватися"], [/kell/, "готуватися"], [/./, "виготовлятися"]],
  kerülni: [[/mennyibe/, "коштувати"], [/./, "потрапляти"]],
  végezni: [[/helyen/, "фінішувати"], [/./, "виконувати"]],
  vezetni: [[/nyilvántart/, "вести"], [/feltárás|kiürítés/, "керувати"], [/sérüléshez/, "призводити (до)"]],
  köszönni: [[/köszönöm|köszönjük/, "дякувати"], [/./, "вітатися"]],
  venni: [[/virágot|laptop|autót/, "купувати"], [/levegőt/, "брати"], [/köszönettel/, "отримувати"]],
  felvenni: [[/hitel|pénz/, "узяти (гроші)"], [/jegyzőkönyv/, "скласти (протокол)"], [/sisak|kabát|kesztyű/, "надягти"]],
  kiadni: [[/lakást/, "здавати в оренду"], [/kézirat/, "видати, опублікувати"], [/./, "видавати"]],
  bekapcsolni: [[/övet/, "пристебнути"], [/világítás/, "увімкнутися"], [/./, "увімкнути"]],
  járni: [[/bírság|védőruha|szünet/, "належати, полагатися"], [/szirénával/, "супроводжуватися"], [/./, "ходити"]],
  átmenni: [[/vizsgá/, "скласти (іспит)"], [/./, "переходити"]],
  lépni: [[/hatályba/, "набирати (чинності)"], [/piacra/, "виходити (на ринок)"], [/területre|térbe/, "заходити"], [/./, "ступати"]],
  felírni: [[/gyógyszer/, "виписати (ліки)"], [/./, "записати"]],
  összekeverni: [[/./, "змішати"]],
  telni: [[/./, "минати"]],
  számítani: [[/n[ae]k$/, "вважатися"], [/./, "мати значення"]],
  rendelni: [[/orvos/, "приймати (пацієнтів)"], [/./, "замовляти"]],
  megfogni: [[/esést/, "стримати"], [/./, "узяти, схопити"]],
  függni: [[/falon|tartón/, "висіти"], [/./, "залежати"]],
  fordulni: [[/h[oeö]z( |$)/, "звертатися"], [/./, "повертати"]],
  folyni: [[/kutatás/, "тривати"], [/./, "текти"]],
  állítani: [[/érzékenység/, "налаштовувати"], [/./, "ставити"]],
  csatlakozni: [[/programhoz|csoporthoz|egyesülethez/, "приєднатися"]],
  kötni: [[/megállapodás|szerződés/, "укладати"], [/./, "вʼязати"]],
  fogni: [[/ragasztó/, "тримати"]],
  elmenni: [[/villany|áram/, "зникнути"], [/./, "піти"]],
  szólni: [[/r[óő]l( |$)/, "розповідати (про)"], [/riasztó|telefon|zene|csengő|sziréna/, "лунати"], [/./, "сказати, повідомити"]],
  állni: [[/ (nekem|neked|neki|nekünk)$/, "пасувати (про одяг)"], [/ból|ből/, "складатися (з)"], [/./, "стояти"]],
  sütni: [[/ nap( |$)/, "світити"], [/./, "пекти, смажити"]],
  hajtani: [[/./, "їхати, гнати"]],
  leírni: [[/mondat/, "описати"], [/./, "записати; описати"]],
  verni: [[/érmét/, "карбувати"], [/./, "бити"]],
};
function sense(verb: string, ua: string, ts: Tok[]): string {
  const clause = ts.map((t) => t.low).join(" ");
  return SENSES[verb]?.find(([re]) => re.test(clause))?.[1] ?? ua;
}

const pres3 = (person: Slot["person"] = "3sg", tense: Slot["tense"] = "pres"): Slot => ({ tense, def: false, person });
/** Verb-like words outside the model: modal kell, lehet, the negative of van, short imperatives. */
const SPECIAL: Record<string, Hit> = {
  kell: { verb: "kell", ua: "треба", slot: pres3() },
  kellett: { verb: "kell", ua: "треба було", slot: pres3("3sg", "past") },
  kellene: { verb: "kell", ua: "треба було б", slot: pres3("3sg", "cond") },
  kéne: { verb: "kell", ua: "треба було б", slot: pres3("3sg", "cond") },
  nincs: { verb: "nincs", ua: "нема", slot: pres3() },
  nincsenek: { verb: "nincs", ua: "нема", slot: pres3("3pl") },
  sincs: { verb: "nincs", ua: "теж нема", slot: pres3() },
  sincsenek: { verb: "nincs", ua: "теж нема", slot: pres3("3pl") },
  lehet: { verb: "lehet", ua: "можна", slot: pres3() },
  lehetett: { verb: "lehet", ua: "можна було", slot: pres3("3sg", "past") },
  lehetne: { verb: "lehet", ua: "можна було б", slot: pres3("3sg", "cond") },
  lett: { verb: "lenni", ua: "стати", slot: pres3("3sg", "past") },
  lettem: { verb: "lenni", ua: "стати", slot: pres3("1sg", "past") },
  lettél: { verb: "lenni", ua: "стати", slot: pres3("2sg", "past") },
  lettünk: { verb: "lenni", ua: "стати", slot: pres3("1pl", "past") },
  lettek: { verb: "lenni", ua: "стати", slot: pres3("3pl", "past") },
  higgy: { verb: "hinni", ua: "вірити", slot: pres3("2sg", "imp") },
  végy: { verb: "venni", ua: "брати", slot: pres3("2sg", "imp") },
  tégy: { verb: "tenni", ua: "класти", slot: pres3("2sg", "imp") },
  ömlik: { verb: "ömleni", ua: "литися", slot: pres3() },
  kiömlött: { verb: "kiömleni", ua: "розлитися", slot: pres3("3sg", "past"), attached: "ki" },
  megszűnt: { verb: "megszűnni", ua: "припинитися", slot: pres3("3sg", "past"), attached: "meg" },
  elment: { verb: "elmenni", ua: "піти; зникнути", slot: pres3("3sg", "past"), attached: "el" },
  játssza: { verb: "játszani", ua: "грати", slot: { tense: "pres", def: true, person: "3sg" } },
  játsszák: { verb: "játszani", ua: "грати", slot: { tense: "pres", def: true, person: "3pl" } },
  kiért: { verb: "kiérni", ua: "прибути (на місце)", slot: pres3("3sg", "past"), attached: "ki" },
};
const QUOTED = new Set(["kell", "nincs", "lehet"]);
/** lehet without an infinitive: Ez veszélyes lehet. */
const MAY_BE: Record<string, string> = { lehet: "може бути", lehetett: "могло бути", lehetne: "могло б бути" };

/** Words that take an infinitive and need no verb of their own: tilos belépni — «заходити заборонено». */
const INF_PREDICATES: Record<string, string> = {
  tilos: "заборонено", szabad: "можна", kötelező: "обовʼязково", érdemes: "варто", muszáj: "треба", lehetséges: "можливо", lehetetlen: "неможливо",
  fontos: "важливо", nehéz: "важко", könnyű: "легко", egyszerű: "просто", jó: "добре", rossz: "погано", kár: "шкода", szükséges: "потрібно",
  felesleges: "зайве", veszélyes: "небезпечно", életveszélyes: "смертельно небезпечно", kellemes: "приємно",
};
/** The ones that hardly ever describe a noun; the others may (veszélyes hulladékot tilos …). */
const INF_FIRST = new Set(["tilos", "szabad", "kötelező", "érdemes", "muszáj", "lehetetlen", "kár"]);

/** Postpositions with their Ukrainian counterpart, for phrases without a verb: a bank mögött — «за банком». */
const POST_UA: Record<string, string> = {
  előtt: "перед", után: "після", mögött: "за", mellett: "біля", alatt: "під", fölött: "над", felett: "над", között: "між", körül: "навколо",
  nélkül: "без", miatt: "через", szerint: "за, згідно з", helyett: "замість", felé: "до, у бік", óta: "від, з", múlva: "через (час)",
  keresztül: "через", iránt: "до", ellen: "проти", közben: "під час", során: "під час", számára: "для", részére: "для", kívül: "поза",
  belül: "всередині", alapján: "на підставі", érdekében: "заради", ellenére: "попри", szemben: "навпроти", át: "через", mentén: "уздовж",
  esetén: "у разі", alól: "з-під", elől: "від (перед)", mögül: "з-за", közül: "з-поміж", mellől: "від (біля)", felől: "з боку; про", fölül: "з-над",
  végén: "наприкінці", elején: "на початку", idején: "за часів", hatására: "під впливом", segítségével: "за допомогою", nyomán: "слідом за",
};

/** The translation shown with the verb: at most two meanings (esni «падати; йти (про дощ)»). */
const gloss = (ua: string) => ua.split(";").slice(0, 2).map((x) => x.trim()).join("; ");

/** Words from outside the course packs (personal topics) join the word lists before their first use. */
const registered: VerbSource[] = [];
const extraNouns: string[] = [];
const extraAdjs: string[] = [];
export function registerWords(items: { hu: string; ua: string; pos?: string; type?: string }[]) {
  for (const i of items) {
    if (i.pos === "verb") registered.push(i);
    else if (i.pos === "noun") extraNouns.push(i.hu.toLowerCase());
    else if (i.pos === "adj" || i.pos === "num") extraAdjs.push(i.hu.toLowerCase());
  }
  lexicon = null;
  nonVerbs = null;
  adjSet = null;
  nounSet = null;
  cache.clear();
}

let lexicon: Map<string, Hit[]> | null = null;
let nonVerbs: Set<string> | null = null;

function lex(): Map<string, Hit[]> {
  if (lexicon) return lexicon;
  const out = new Map<string, Hit[]>();
  const add = (form: string, hit: Hit) => {
    const k = form.toLowerCase();
    const xs = out.get(k);
    if (!xs) out.set(k, [hit]);
    else if (!xs.some((h) => h.verb === hit.verb && h.prefix === hit.prefix && sameSlot(h.slot, hit.slot))) xs.push(hit);
  };
  const course = allItems.filter(isConjugable);
  const have = new Set(course.map((i) => i.hu));
  const extra: Item[] = [];
  for (const v of [...EXTRA_VERBS, ...registered]) {
    if (have.has(v.hu) || !v.hu.endsWith("ni") || v.hu.includes(" ")) continue;
    have.add(v.hu);
    const base = { ...v, id: `x-${v.hu}`, type: "word", pos: "verb", harmony: v.harmony ?? guessHarmony(v.hu.slice(0, -2)) } as Item;
    // Unknown flags: both the plain and the -ik paradigm (kezdődik).
    if (v.conj) extra.push(base);
    else extra.push(base, { ...base, conj: { ik: true } });
  }
  for (const it of [...course, ...extra]) {
    // Definite forms too, even for verbs the course treats as intransitive: Melyik nyelvjárást beszéled?
    const item = it.conj?.tr ? it : ({ ...it, conj: { ...it.conj, tr: true } } as Item);
    const ua = gloss(GLOSS[item.hu] ?? item.ua);
    const [pre, base] = splitPrefix(item.hu);
    // A prefix that the future keeps in front (el fogok menni) is separable; beszélni's "be" is not.
    const separable = !!pre && conjugate(item, { tense: "fut", def: false, person: "1sg" }).startsWith(`${pre} `);
    add(item.hu, { verb: item.hu, ua, attached: separable ? pre : undefined });
    if (separable) add(base, { verb: item.hu, ua, prefix: pre });
    // látlak, szeretlek: I — you.
    const you = conjugate(item, { tense: "pres", def: false, person: "2sg" });
    if (you && !you.includes(" ")) {
      const back = item.harmony === "back";
      const f = `${you.replace(/(asz|esz|sz|ol|el|öl)$/, "")}${back ? "lak" : "lek"}`;
      add(f, { verb: item.hu, ua, slot: { tense: "pres", def: false, person: "1sg" }, attached: separable ? pre : undefined });
    }
    for (const slot of slotsFor(item)) {
      const f = conjugate(item, slot);
      if (!f) continue;
      if (slot.tense === "fut" && f.includes(" ")) continue; // fog + infinitive: found through fog and the infinitive
      const parts = f.split(" ");
      if (parts.length === 2) add(parts[0], { verb: item.hu, ua, slot, prefix: parts[1] }); // menj el, nézd meg
      else if (parts.length === 1) {
        const glued = separable && f.startsWith(pre);
        add(f, { verb: item.hu, ua, slot, attached: glued ? pre : undefined });
        if (glued) add(f.slice(pre.length), { verb: item.hu, ua, slot, prefix: pre });
      }
    }
  }
  // kell, lehet, nincs win over the model (lehet is «можна», not a form of lenni).
  for (const [w, h] of Object.entries(SPECIAL)) out.set(w, [h]);
  lexicon = out;
  return out;
}

const sameSlot = (a?: Slot, b?: Slot) => (!a && !b) || (!!a && !!b && a.tense === b.tense && a.def === b.def && a.person === b.person);

/** Past-tense look-alikes that examples use as adjectives or nouns: Ez a hely foglalt. */
const ADJ_PAST = new Set(["foglalt", "tisztelt", "védett", "fedett", "felnőtt", "előírt", "engedélyezett", "bejelentett", "bizonyított"]);
/** Words that are something else first: vár (castle), fél (half), nő (woman), ért (for). */
function nonVerbWords(): Set<string> {
  if (nonVerbs) return nonVerbs;
  nonVerbs = new Set([...allItems.filter((i) => i.type === "word" && i.pos !== "verb").map((i) => i.hu.toLowerCase()), ...extraNouns, ...extraAdjs]);
  for (const w of ["is", "meg", "értem", "érted", "érte", "értünk", "értetek", "értük", "hat", "vagy"]) nonVerbs.add(w);
  return nonVerbs;
}

/* ---------- words ---------- */

const QUESTION = new Set(["ki", "kik", "kit", "kinek", "kivel", "kié", "kitől", "kiről", "mi", "mik", "mit", "mire", "miről", "miből", "mivel", "miben", "minek", "hol", "hova", "hová", "honnan", "mikor", "mikorra", "mióta", "meddig", "hogyan", "miért", "mennyi", "mennyit", "mennyibe", "mennyiért", "hány", "hányat", "hányadik", "hányadika", "hányas", "hánykor", "hányan", "melyik", "melyiket", "milyen", "milyet", "merre", "mekkora"]);
const NEG = new Set(["nem", "ne", "sem", "se"]);
/** Negative words that come together with nem / nincs, as in Ukrainian. */
const NEG_WORDS: Record<string, string> = {
  soha: "ніколи не", sosem: "ніколи не", senki: "ніхто не", senkit: "нікого не", senkinek: "нікому не", semmi: "нічого не", semmit: "нічого не", semmiben: "ні в чому не",
  sehol: "ніде не", sehova: "нікуди не", sehogy: "ніяк не", egyáltalán: "зовсім не", semmilyen: "жоден … не", semmiféle: "жоден … не", semmiképpen: "нізащо не", semmiképp: "нізащо не",
};
const ARTICLES = new Set(["a", "az", "egy"]);
const DEF_ART = new Set(["a", "az"]);
/** Demonstratives that stand alone unless a/az follows (ez a ház). "az" itself is taken as the article. */
const DEMONSTRATIVE = new Set(["ez", "ezt", "azt", "ezek", "azok", "ezeket", "azokat", "ennek", "annak", "ezzel", "azzal", "ebben", "abban", "erre", "arra", "erről", "arról", "ettől", "attól", "ehhez", "ahhoz", "ezen", "azon"]);
/** Focus particles: they belong to the phrase after them, article and all (csak a kijelölt helyen). */
const PARTICLES = new Set(["csak", "még", "már", "pont", "éppen", "legalább", "majdnem", "főleg", "különösen", "szintén", "akár", "egészen", "is"]);
/** Words that lean on the next one: nagyon jó, minden nap. */
const PREMOD = new Set(["a", "az", "egy", "nagyon", "túl", "elég", "egészen", "kicsit", "minden", "sok", "kevés", "néhány", "pár", "több", "kevesebb", "legalább", "majdnem", "pont", "éppen", "csak", "is", "még", "már", "olyan", "ilyen", "milyen", "melyik", "hány", "mennyi", "valamelyik", "másik", "saját", "egész", "fél", "negyed", "háromnegyed", "mínusz", "különösen", "főleg", "külön", "legfeljebb", "tök", "minél"]);
/** Words that follow what they belong to: a ház előtt, én is. */
const POSTPOS = new Set([...Object.keys(POST_UA).filter((w) => w !== "át"), "is", "sem", "pedig"]);
const NOM_PRON = new Set(["én", "te", "ő", "mi", "ti", "ők", "ön", "önök", "maga", "maguk", "ez", "az", "ezek", "azok", "valaki", "senki", "mindenki", "valami", "semmi", "minden"]);
const CONJ = new Set(["hogy", "mert", "ha", "amikor", "amíg", "mielőtt", "miután", "mint", "ahol", "ahova", "ahogy", "ami", "amit", "aki", "akit", "akinek", "amely", "amelyik", "amennyiben", "és", "de", "vagy", "hanem", "ezért", "tehát", "aztán", "majd", "viszont", "pedig", "illetve", "sőt", "mivel", "bár", "habár", "noha", "míg", "hiszen"]);
const CONJ_UA: Record<string, string> = { mint: "ніж", hanem: "а", de: "але", viszont: "зате", aztán: "потім", ezért: "тому", tehát: "отже", mert: "бо", ha: "якщо", hogy: "що", majd: "потім", bár: "хоч" };
/** Conjunctions that join two parts without a comma before them. */
const NO_COMMA = new Set(["és", "vagy", "illetve"]);
/** Conjunctions that open a new part even without a comma before them; és, vagy, pedig, majd also join words. */
const SPLITS = new Set(["hogy", "mert", "ha", "amikor", "amíg", "mielőtt", "miután", "ahol", "ahova", "ahogy", "ami", "amit", "aki", "akit", "akinek", "amely", "amelyik", "amennyiben", "mivel", "bár", "míg", "de", "hanem"]);
/** After these vagy is the verb (te vagy), not «or»: Biztos vagy benne? */
const AFTER_VAGY = new Set(["benne", "ma", "most", "itt", "ott", "már", "még", "mindig"]);
/** One-word additions after or before a comma: Igen, …; …, köszönöm. */
const ASIDE = new Set(["igen", "nem", "jó", "rendben", "köszönöm", "köszi", "kösz", "persze", "sajnos", "bocsánat", "elnézést", "szia", "sziasztok", "helló", "halló", "nos", "hát", "oké", "kérem", "kérlek", "tessék", "na", "ó", "jaj", "hú", "igazán", "szerintem", "egyébként", "például", "természetesen", "valóban", "tényleg", "remélem", "gondolom", "ugye", "vigyázat", "figyelem"]);
/** Closings of a letter: Tisztelettel: Kovács Péter. */
const CLOSINGS: Record<string, string> = { tisztelettel: "з повагою", üdvözlettel: "з привітом", barátsággal: "по-дружньому", szeretettel: "з любовʼю", köszönettel: "з подякою" };
/** Words that say how much or what kind, predicates like adjectives: Sok a munka. */
const QUANT = new Set(["sok", "kevés", "több", "kevesebb", "elég", "ilyen", "olyan", "kész", "minden", "semmi", "más"]);
const PARTICIPLE = /(ható|hető|andó|endő)$/;
/** Adverbs that lean on the verb without being stressed: még folyik, már indulok. */
const LIGHT: Record<string, string> = { még: "ще", már: "вже", mindig: "завжди", gyakran: "часто", ritkán: "рідко", néha: "інколи", most: "зараз", éppen: "саме зараз", újra: "знову", ismét: "знову", csak: "лише", gyakorlatilag: "практично" };
/** Demonstratives take the case of their noun: ezt a házat, erre a házra — but Ezt a törvény tiltja. */
const DEMO_CASE: [RegExp, RegExp][] = [
  [/^(ezt|azt|ezeket|azokat)$/, /t$/],
  [/^(ennek|annak)$/, /n[ae]k$/],
  [/^(ebben|abban)$/, /b[ae]n$/],
  [/^(erre|arra)$/, /r[ae]$/],
  [/^(erről|arról)$/, /r[óő]l$/],
  [/^(ettől|attól)$/, /t[óő]l$/],
  [/^(ehhez|ahhoz)$/, /h[oeö]z$/],
  [/^(ezen|azon)$/, /n$/],
];

interface Tok {
  raw: string;
  /** Without punctuation, as written. */
  w: string;
  low: string;
  /** A comma, semicolon, colon or the end of an inner sentence follows. */
  pause: boolean;
  /** The end of an inner sentence: Tűz van! Mindenki … */
  stop: boolean;
}

function tokens(hu: string): Tok[] {
  return hu
    .trim()
    .split(/\s+/)
    .map((raw, i, all) => {
      // An ordinal keeps its dot inside the sentence: a 19. század.
      const w = /^\d[\d–-]*\.$/.test(raw) && i < all.length - 1 ? raw : raw.replace(/^[„"«(]+|[.!?…,;:)"”»]+$/g, "");
      const stop = i < all.length - 1 && /[.!?]["”»)]*$/.test(raw) && !/^\d/.test(raw);
      // Hogy jutok el …? — «як», not the conjunction «що».
      const low = i === 0 && /\?$/.test(hu.trim()) && w.toLowerCase() === "hogy" ? "hogyan" : w.toLowerCase();
      return { raw, w, low, pause: stop || /[,;:–—]["”»)]*$/.test(raw), stop };
    })
    .filter((t) => t.w);
}

let adjSet: Set<string> | null = null;
let nounSet: Set<string> | null = null;
function adjectives(): Set<string> {
  adjSet ??= new Set([...allItems.filter((i) => i.pos === "adj" || i.pos === "num").map((i) => i.hu.toLowerCase()), "kis", "szilárd", "apró", "régi", "magas", ...extraAdjs]);
  return adjSet;
}
function nouns(): Set<string> {
  nounSet ??= new Set([...allItems.filter((i) => i.pos === "noun").map((i) => i.hu.toLowerCase()), "rész", "szám", "cél", "ok", "név", "tulajdon", "épület", "méter", "kilométer", "folt", "flakon", "lap", "major", "műszak", "vonal", "fele", ...extraNouns]);
  return nounSet;
}
const known = (low: string) => nouns().has(low) || adjectives().has(low) || NOM_PRON.has(low);
/** Ends in a known noun, as compounds do: vaslelet (lelet), akkumulátorcsere (csere), őskor (kor). */
function compound(low: string): boolean {
  if (/(ős|közép|bronz|vas|réz|kő|új|jég)kor$/.test(low)) return true;
  for (let k = 2; k <= low.length - 4; k++) if (nouns().has(low.slice(k))) return true;
  // Three letters are enough only for these: honlap, kórház, talajvíz, bálázógép.
  return low.length >= 6 && /(lap|ház|víz|gép|fém)$/.test(low);
}
const isNoun = (low: string) => nouns().has(low) || nouns().has(low.replace(/á$/, "a").replace(/é$/, "e"));
/** A case ending on a word that is not itself a dictionary word: a pékségben, nyáron, a tónál. */
function caseMarked(low: string): boolean {
  if (known(low) || QUANT.has(low) || PREMOD.has(low) || compound(low)) return false;
  // veszélytelen is an adjective, légi felvételen a place.
  if (/(tlan|tlen|talan|telen)$/.test(low) && !isNoun(low.slice(0, -2)) && !compound(low.slice(0, -2))) return false;
  // főcsappal, térddel: v of -val/-vel melts into the consonant before it.
  if (low.length > 5 && /(bb|cc|dd|ff|gg|kk|ll|mm|nn|pp|rr|ss|tt|zz|ssz|zzs|ggy|nny|lly|ccs)[ae]l$/.test(low)) return true;
  const m = low.match(/^(.*?)(ban|ben|ba|be|ból|ből|ra|re|ról|ről|nak|nek|val|vel|hoz|hez|höz|nál|nél|tól|től|ig|ért|ként|kor|on|en|ön|án|én|ul|ül)$/);
  // Two letters are too short to guess a stem from: tóban, but not kora.
  if (m && (m[1].length > 2 || isNoun(m[1]))) return true;
  return low.endsWith("n") && isNoun(low.slice(0, -1));
}
/** An accusative: évet, sikert, elnézést (not a noun that simply ends in t, like vonat, nor kopott, használt). */
function accusative(low: string): boolean {
  if (low.length <= 3 || !low.endsWith("t") || low.endsWith("tt") || known(low) || low in POST_UA || NOT_ADJ.has(low) || PREMOD.has(low) || LEADS.has(low) || ADJ_PAST.has(low) || /(int|ént)$/.test(low)) return false;
  if (isNoun(low.slice(0, -1))) return true;
  if (compound(low)) return false;
  const is3sg = (w: string, tense: Slot["tense"]) => (lex().get(w) ?? []).some((h) => h.slot?.tense === tense && h.slot.person === "3sg" && !h.slot.def);
  // használt (used), használat (use): forms of a verb.
  return !is3sg(low, "past") && !(/[ae]t$/.test(low) && !isNoun(low.slice(0, -2)) && is3sg(low.slice(0, -2), "pres"));
}

/* ---------- analysis ---------- */

interface VerbAt {
  i: number;
  hit: Hit;
  /** Index of the separated prefix after the verb, -1 when there is none. */
  prefixAt: number;
}

const SEP = ["keresztül", "vissza", "össze", "előre", "hátra", "végig", "körül", "tovább", "hozzá", "félre", "haza", "neki", "bele", "tönkre", "létre", "helyre", "újra", "abba", "meg", "el", "ki", "be", "fel", "föl", "le", "át", "oda", "ide", "szét", "rá", "alá", "elő", "túl"];
const SEP_SET = new Set(SEP);

/** Hits for a word, with a prefix stripped when the word itself is unknown: megmutatom → meg + mutatom. */
function hitsFor(low: string): Hit[] {
  const L = lex();
  const direct = L.get(low);
  if (direct) return direct;
  if (nonVerbWords().has(low)) return [];
  for (const p of SEP) {
    if (!low.startsWith(p) || low.length - p.length < 2) continue;
    const rest = L.get(low.slice(p.length));
    if (!rest) continue;
    // The meaning of a prefixed verb is often not that of the base (elő + írni), so no gloss.
    const hits = rest.filter((h) => !h.prefix && !h.attached && !h.pred && !QUOTED.has(h.verb)).map((h) => ({ ...h, verb: `${p}${h.verb}`, ua: GLOSS[`${p}${h.verb}`] ?? "", attached: p }));
    if (hits.length) return hits;
  }
  return [];
}

/** Adjective-like endings of words the lists do not know: római, sűrített, tartózkodási, vízálló. */
const ADJ_LIKE = /(szobás|féle|jelű|i|[aeioöuüóő]s|ú|ű|ó|ő|tt|[aeáéioöuü]lt|ít|nyi|beli|tlan|tlen|talan|telen|bb|ható|hető|szerű|mentes|képes|barát|ékony|ékeny|dik|barna|sárga|fekete|szürke)$/;
const NOT_ADJ = new Set(["itt", "ott", "együtt", "tovább", "mielőtt", "inkább", "leginkább", "később", "előbb", "hamarabb", "gyorsabban", "minél", "mindig", "eddig", "addig", "pedig", "mellett", "alatt", "között", "fölött", "felett", "miatt", "helyett", "előtt"]);
/** An adjective by its ending: római, sűrített, vízálló — not a function word that happens to end like one (itt, tovább). */
const adjEnding = (low: string) => low.length >= 4 && !/[^aeiouáéíóöőúüű]ni$/.test(low) && !NOT_ADJ.has(low) && !known(low) && !lex().has(low) && ADJ_LIKE.test(low) && !possessed(low);
const attributive = (t: Tok, next?: Tok) => !!next && adjEnding(t.low) && !ARTICLES.has(next.low) && !CONJ.has(next.low) && !POSTPOS.has(next.low) && !NEG.has(next.low) && !SEP_SET.has(next.low);
/** Friss, hangosak, működőképes, olvasható: an adjective, singular or plural, known or by its ending. */
function adjectiveLike(low: string): boolean {
  if (adjectives().has(low) || QUANT.has(low) || PARTICIPLE.test(low) || low === "való" || adjEnding(low)) return true;
  const sg = low.replace(/(ak|ek|ok|ök|k)$/, "");
  return sg !== low && [sg, sg.replace(/á$/, "a").replace(/é$/, "e")].some((w) => adjectives().has(w) || adjEnding(w));
}
const isNumeral = (low: string) =>
  /^\d/.test(low) ||
  /^(első|utolsó|egy|két|kettő|három|négy|öt|hat|hét|nyolc|kilenc|tíz|tizen\S*|húsz|huszon\S*|(harminc|negyven|ötven|hatvan|hetven|nyolcvan|kilencven)\S*|(két|három|négy|öt|hat|hét|nyolc|kilenc|tíz)?(száz|ezer|millió)\S*|\S+dik)$/.test(low);

const CASES = ["ban", "ben", "ba", "be", "ból", "ből", "ra", "re", "ról", "ről", "nak", "nek", "val", "vel", "hoz", "hez", "höz", "nál", "nél", "tól", "től", "ig", "ért", "n", "t"];
const POSS = ["jai", "jei", "ai", "ei", "i", "uk", "ük", "juk", "jük", "unk", "ünk", "om", "em", "öm", "am", "od", "ed", "öd", "ad", "m", "d", "nk", "ink", "itok", "itek", "ik", "im", "id"];
/** The ending without a case (raktára) and before one, where a/e lengthen (raktárába). */
const POSS_END = ["ja", "je", "a", "e", ...POSS];
const POSS_MID = ["já", "jé", "á", "é", ...POSS];
/** Nouns that stand before another noun as its material or people: a bronz karperec, az avar sírok. */
const ATTR_NOUNS = new Set(["bronz", "vas", "arany", "ezüst", "réz", "ólom", "acél", "fém", "fa", "üveg", "műanyag", "papír", "gumi", "bőr", "hun", "avar", "török", "kelta", "szarmata", "magyar", "német", "angol", "ukrán", "osztrák", "szlovák"]);
/** Pronoun forms and adverbs that only look possessed: benne, vele, ide. */
const NOT_OWNED = new Set(["benne", "bele", "belőle", "vele", "neki", "nála", "tőle", "róla", "rajta", "hozzá", "rá", "érte", "ide", "oda", "haza", "össze", "vissza", "messze", "tele", "velem", "veled", "nekem", "neked", "nálam", "nálad", "magam", "magad", "maga", "magát", "tegnap", "este", "reggel", "közben", "azonnal", "gyakran", "ritkán", "régen", "nemrég", "tavaly", "idén"]);
/** Owned forms with a shortened stem: név → neve, nevét; fél → felében. */
const OWNED_FORMS = new Set(["neve", "nevét", "nevével", "keze", "kezét", "fele", "felét", "felében", "közepén", "szélén", "tetején", "alján", "ideje", "idejét"]);
/** A possessed form of a known noun: raktárába (raktár), egészségét (egészség), tagjai (tag). */
function possessed(low: string): boolean {
  if (OWNED_FORMS.has(low)) return true;
  if (known(low) || low in POST_UA || NOT_OWNED.has(low) || PREMOD.has(low)) return false;
  const stemOf = (a: string, ends: string[]) =>
    ends.some((p) => {
      if (!a.endsWith(p) || a.length - p.length < 2) return false;
      const stem = a.slice(0, a.length - p.length);
      // autói, kutyái — but ügyintézési, katonai are adjectives in -i.
      if (p === "i" && !/[áéíóöőúüűo]$/.test(stem)) return false;
      return isNoun(stem);
    });
  return stemOf(low, POSS_END) || CASES.some((c) => low.endsWith(c) && stemOf(low.slice(0, low.length - c.length), POSS_MID));
}

/** An owned noun, known or by its ending: a szár hossza, a pénzérme évszáma. */
function owned(low: string): boolean {
  if (possessed(low)) return true;
  if (low.length < 4 || known(low) || NOT_OWNED.has(low) || lex().has(low) || PREMOD.has(low) || PLACE_WORDS.has(low) || low in POST_UA || timeWord(low)) return false;
  if (/(j?a|j?e|[ae]i)$/.test(low) && !caseMarked(low) && !adjEnding(low) && !/nt[ae]$/.test(low)) return true;
  // With a case after it: származását, előlapján, honlapjáról. portán, szirénával may be porta, sziréna: only a known stem or a noun in -ás/-ság counts.
  const m = low.match(/^(.{2,}?)j?[áé](t|ban|ben|ba|be|ból|ből|ra|re|ról|ről|nak|nek|val|vel|hoz|hez|nál|nél|tól|től|ért|ig|n)$/);
  return !!m && (compound(m[1]) || /(ás|és|ság|ség)$/.test(m[1]));
}
/** An adverb made from an adjective: erősen, gyorsan, tisztán. */
const adverb = (low: string) => /(ban|ben)$/.test(low) ? FIGURATIVE.has(low) : /n$/.test(low) && [2, 1].some((k) => [low.slice(0, -k), low.slice(0, -k).replace(/á$/, "a").replace(/é$/, "e")].some((w) => adjectives().has(w) || (k === 2 && /(an|en)$/.test(low) && /[eoaö]s$/.test(w) && adjEnding(w))));
/** In -ban/-ben but not a place: szóban (orally), esőben (in rainy weather). */
const FIGURATIVE = new Set(["szóban", "írásban", "esőben", "hóban", "hidegben", "melegben", "általában", "sorban"]);
/** Nouns that stand before any noun as its kind, at the start of a phrase too: tűzoltó készülék, tartalék elem. */
const KIND = new Set(["tűzoltó", "tartalék", "vegetáriánus", "műemlék"]);
/** Participles that take their place or object along: a portán lévő doboz, két veszélyt jelző piktogram. */
const PLACE_PARTICIPLE = new Set(["lévő", "levő", "néző", "álló", "fekvő", "járó", "szóló", "való", "tartozó", "található", "függő"]);
const OBJECT_PARTICIPLE = new Set(["jelző", "okozó", "tartalmazó", "igazoló", "végző", "szennyező", "kérő"]);

/** The finite verb of a stretch of words, preferring words that are nothing else. */
function findVerb(ts: Tok[], exclaim: boolean): VerbAt | null {
  const nv = nonVerbWords();
  let best: (VerbAt & { score: number }) | null = null;
  ts.forEach((t, i) => {
    // hány is "how many", not hányni; foglalt, tisztelt describe someone.
    if (QUESTION.has(t.low) || ADJ_PAST.has(t.low)) return;
    const prev = ts[i - 1]?.low;
    const next = ts[i + 1];
    // a nő, egy fél, a vár: after an article or an adjective the word is the noun.
    if (nv.has(t.low) && prev && (ARTICLES.has(prev) || DEMONSTRATIVE.has(prev) || adjectives().has(prev))) return;
    // vagy is "or" between two words; the verb (te) vagy ends the clause or follows a question word or te.
    if (t.low === "vagy" && next && !(prev && (QUESTION.has(prev) || prev === "te" || prev === "ti" || AFTER_VAGY.has(next.low)))) return;
    const hits = hitsFor(t.low);
    for (const h0 of hits) {
      let hit = h0;
      if (!hit.slot) continue;
      const twin = (tense: Slot["tense"], person?: Slot["person"]) => hits.some((h) => h.verb === hit.verb && h.slot?.tense === tense && (!person || h.slot.person === person));
      // Beszéljük meg nyugodtan.: a verb in front with its prefix right after it can only be an imperative.
      const opens = !!hit.prefix && i === 0 && next?.low === hit.prefix && !t.pause;
      // A present form that is also an imperative (várjuk) is an imperative only in "…!".
      if (hit.slot.tense === "imp" && !exclaim && !opens && twin("pres")) continue;
      if (hit.slot.tense === "pres" && opens && twin("imp")) continue;
      // Emelkedtek az árak: "they" in the past, not "you" now, unless ti is there.
      if (hit.slot.tense === "pres" && hit.slot.person === "2pl" && twin("past", "3pl") && !ts.some((u) => u.low === "ti")) continue;
      // a kijelölt helyen, a sűrített levegő: a past form after an article and before a noun is an adjective.
      if (hit.slot.tense === "past" && hit.slot.person === "3sg" && !hit.slot.def && next && prev && (ARTICLES.has(prev) || adjectives().has(prev) || PREMOD.has(prev)) && !NEG.has(next.low) && !ARTICLES.has(next.low)) continue;
      let prefixAt = -1;
      if (hit.prefix) {
        prefixAt = ts.findIndex((u, j) => j > i && u.low === hit.prefix);
        if (prefixAt < 0) {
          // A bare base form needs its prefix later in the clause (fekszem … le).
          if (hit.slot!.tense !== "imp") continue;
          // Nyomd meg!: the imperative of elnyomni without its prefix belongs to nyomni itself.
          const base = splitPrefix(hit.verb)[1];
          hit = { ...hit, verb: base, ua: GLOSS[base] ?? "", prefix: undefined };
        }
      }
      const score =
        (nv.has(t.low) ? 0 : 2) +
        (prefixAt >= 0 ? 1 : 0) +
        (h0.prefix && !hit.prefix ? -1 : 0) +
        (hit.verb === "fogni" ? -1 : 0) +
        // Magasban végzett munkához testheveder kell: a past form before a noun is a participle when there is another verb.
        (hit.slot!.tense === "past" && hit.slot!.person === "3sg" && !hit.slot!.def && next && !t.pause && (isNoun(next.low) || caseMarked(next.low) || accusative(next.low) || compound(next.low)) ? -1.5 : 0) +
        (exclaim && h0.slot!.tense === "imp" ? 0.5 : 0);
      if (!best || score > best.score) best = { i, hit, prefixAt, score };
    }
  });
  if (!best) return null;
  const b: VerbAt = best;
  // Indokolja meg!, Oltsd el a tüzet!: a prefix right after a verb that has none of its own.
  const after = ts[b.i + 1];
  if (b.prefixAt < 0 && !b.hit.prefix && !b.hit.attached && !b.hit.pred && after && SEP_SET.has(after.low) && after.low !== "neki" && !ts[b.i].pause && !QUOTED.has(b.hit.verb) && b.hit.verb !== "lenni") {
    const verb = `${after.low}${b.hit.verb}`;
    return { i: b.i, hit: { ...b.hit, verb, ua: (lex().get(verb) ?? []).find((h) => !h.slot)?.ua ?? GLOSS[verb] ?? "", prefix: after.low }, prefixAt: b.i + 1 };
  }
  return b;
}

/** An infinitive, plain or with a personal ending (kapcsolnom), with what is known about it. */
function infinitiveAt(t: Tok): Hit | null {
  // hagyni itself, not the base of kihagyni.
  const pick = (hs: Hit[]) => hs.find((h) => !h.slot && !h.prefix) ?? (hs.some((h) => !h.slot) ? { verb: t.low, ua: GLOSS[t.low] ?? "" } : null);
  const plain = pick(hitsFor(t.low));
  if (plain) return plain;
  // With a personal ending: kell mennem, készülnöm, tanulnunk.
  const m = t.low.match(/^(.{2,}n)(om|em|öm|od|ed|öd|ia|ie|unk|ünk|otok|etek|ötök|iuk|iük)$/);
  if (m) {
    const h = pick(hitsFor(`${m[1]}i`));
    if (h) return { ...h, verb: h.verb === t.low ? `${m[1]}i` : h.verb };
  }
  // An infinitive the lexicon does not know: fémkeresőzni, kitámasztani.
  if (t.low.length >= 5 && t.low.endsWith("ni") && !nonVerbWords().has(t.low)) return { verb: t.low, ua: GLOSS[t.low] ?? "" };
  return null;
}
function infinitiveIn(ts: Tok[]): { t: Tok; hit: Hit } | null {
  for (const t of ts) {
    const hit = infinitiveAt(t);
    if (hit) return { t, hit };
  }
  return null;
}

/** tilos + infinitive and the like, for a clause without a finite verb. */
function findPred(ts: Tok[]): VerbAt | null {
  if (!infinitiveIn(ts)) return null;
  // Veszélyes hulladékot tilos …: tilos, not the adjective of a noun.
  const at = (ok: (low: string) => boolean) => ts.findIndex((t, k) => t.low in INF_PREDICATES && ok(t.low) && !(ts[k + 1] && !INF_FIRST.has(t.low) && (isNoun(ts[k + 1].low) || accusative(ts[k + 1].low))));
  const strong = at((low) => INF_FIRST.has(low));
  const i = strong >= 0 ? strong : at(() => true);
  if (i < 0) return null;
  return { i, hit: { verb: ts[i].low, ua: INF_PREDICATES[ts[i].low], slot: pres3(), pred: true }, prefixAt: -1 };
}

/** Split at commas and at clause conjunctions; asides (Igen, …, köszönöm) stay separate. */
function clauses(ts: Tok[], exclaim: boolean): Tok[][] {
  const out: Tok[][] = [];
  let cur: Tok[] = [];
  ts.forEach((t, k) => {
    // Kicserélik vagy visszafizetik?: és, vagy join two clauses when each has its verb.
    const joins = () => {
      const end = ts.findIndex((u, j) => j > k && u.pause);
      return !!findVerb(cur, exclaim) && !!findVerb(ts.slice(k + 1, end < 0 ? undefined : end + 1), exclaim);
    };
    if (cur.length && (SPLITS.has(t.low) || ((t.low === "és" || t.low === "vagy") && joins()))) {
      out.push(cur);
      cur = [];
    }
    cur.push(t);
    if (t.pause) {
      out.push(cur);
      cur = [];
    }
  });
  if (cur.length) out.push(cur);
  return out;
}

/** Group words into phrases: articles and adjectives join the next word, postpositions the one before. */
function chunks(ts: Tok[]): Tok[][] {
  const out: Tok[][] = [];
  let cur: Tok[] = [];
  const adj = adjectives();
  ts.forEach((t, k) => {
    const next = ts[k + 1];
    if ((t.low === "és" || t.low === "vagy") && !cur.length && out.length && next) {
      cur = [...out.pop()!, t];
      return;
    }
    if (POSTPOS.has(t.low) && (cur.length || out.length)) {
      if (cur.length) {
        out.push([...cur, t]);
        cur = [];
      } else out[out.length - 1].push(t);
      return;
    }
    // a falutól távol
    if (t.low === "távol" && !cur.length && out.length && /t[óő]l$/.test(headOf(out[out.length - 1]).low)) {
      out[out.length - 1].push(t);
      return;
    }
    // An article opens a new phrase unless a demonstrative or csak, még stands before it: ez a ház, csak a kijelölt helyen.
    const prev = cur[cur.length - 1];
    if (ARTICLES.has(t.low) && prev && !PARTICLES.has(prev.low) && prev.low !== "és" && prev.low !== "vagy" && !(DEF_ART.has(t.low) && (DEMONSTRATIVE.has(prev.low) || (prev.low === "az" && cur.length === 1)))) {
      out.push(cur);
      cur = [];
    }
    cur.push(t);
    const demo = DEMONSTRATIVE.has(t.low);
    const demoCase = DEMO_CASE.find(([re]) => re.test(t.low))?.[1];
    const demoAgrees = !demoCase || ts.slice(k + 2, k + 6).some((u) => demoCase.test(u.low));
    // A bare noun before another noun is its attribute: öt darab zsemlét, egy bronz töredéket.
    const nounAttr = !!next && nouns().has(t.low) && cur.length <= 3 && !cur.some((u) => DEF_ART.has(u.low)) && (nouns().has(next.low) || accusative(next.low) || caseMarked(next.low)) && (cur.length > 1 || isNumeral(prev?.low ?? ""));
    // The owner before what it owns, adjectives in between or not: a múzeum raktárába, a hulladék nagy része.
    let j = k + 1;
    while (j < ts.length - 1 && !ts[j - 1].pause && (adj.has(ts[j].low) || isNumeral(ts[j].low) || adjEnding(ts[j].low)) && !owned(ts[j].low)) j++;
    const owner = !!next && !t.pause && owned(ts[j].low) && !caseMarked(t.low) && !accusative(t.low) && !adj.has(t.low) && (nouns().has(t.low) || nominative([t], false) || cur.length > 1);
    // A material or a people before a noun: a bronz karperec, az avar sírokban.
    const material = !!next && !t.pause && ATTR_NOUNS.has(t.low) && (cur.length > 1 || isNoun(next.low) || compound(next.low) || accusative(next.low)) && !ARTICLES.has(next.low) && !adjectiveLike(next.low) && !adverb(next.low) && !CONJ.has(next.low) && !NEG.has(next.low);
    // a nem veszélyes hulladék; a megfigyelt jelenség.
    const afterArticle = !!next && !t.pause && !ARTICLES.has(next.low) && !CONJ.has(next.low) && !NEG.has(next.low) && ((NEG.has(t.low) && !!prev && ARTICLES.has(prev.low)) || (lex().get(t.low) ?? []).some((h) => h.slot?.tense === "past" && h.slot.person === "3sg" && !h.slot.def));
    // A name of two words: Szent István, Kovács Péter.
    const name = !!next && /^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(t.w) && /^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(next.w) && !t.pause;
    // két veszélyt jelző piktogram, a bejáratnál levő főcsappal, jól látható helyen: a participle with what belongs to it.
    const participle =
      !!next && !!ts[k + 2] && !t.pause && !next.pause && !ARTICLES.has(ts[k + 2].low) && !POSTPOS.has(ts[k + 2].low) &&
      ((accusative(t.low) && OBJECT_PARTICIPLE.has(next.low)) || (caseMarked(t.low) && PLACE_PARTICIPLE.has(next.low)) || ((t.low === "jól" || adverb(t.low)) && /[óő]$/.test(next.low) && adjEnding(next.low)));
    // jövő héten, engedély nélküli, 1,35 méter magasan, tűzoltó készülék
    const pair =
      !!next && !t.pause &&
      (((t.low === "jövő" || t.low === "múlt") && timeLike([next])) || /^nélküli/.test(next.low) || PLACE_PARTICIPLE.has(t.low) || OBJECT_PARTICIPLE.has(t.low) || (/^(méter|centi|kilométer|fok|év)$/.test(t.low) && /^(magas|mély|széles|hosszú|távol)/.test(next.low)) ||
        (KIND.has(t.low) && !lex().has(next.low) && (isNoun(next.low) || accusative(next.low) || compound(next.low) || caseMarked(next.low))) || (t.low === "karbantartó" && next.low.startsWith("cég")));
    const leans = demo ? !!next && DEF_ART.has(next.low) && demoAgrees : (PREMOD.has(t.low) && next?.low !== "rendben") || participle || pair || adj.has(t.low) || isNumeral(t.low) || attributive(t, next) || nounAttr || owner || name || material || afterArticle;
    if (!leans || !next) {
      out.push(cur);
      cur = [];
    }
  });
  if (cur.length) out.push(cur);
  return out;
}

/** Phrases of a clause without a verb: a definite phrase does not end in an adjective, so that is what is said of it (a magyar | nehéz). */
function verblessChunks(ts: Tok[]): Tok[][] {
  const cs = chunks(ts);
  const c = cs[cs.length - 1];
  if (!c || !DEF_ART.has(c[0].low) || c.length < 3) return cs;
  const l = c[c.length - 1];
  if (nouns().has(l.low) || POSTPOS.has(l.low) || !adjectiveLike(l.low)) return cs;
  let k = c.length - 1;
  while (k > 2 && (PARTICLES.has(c[k - 1].low) || ["nagyon", "túl", "elég"].includes(c[k - 1].low))) k--;
  return [...cs.slice(0, -1), c.slice(0, k), c.slice(k)];
}

const headOf = (chunk: Tok[]) => [...chunk].reverse().find((t) => !POSTPOS.has(t.low)) ?? chunk[chunk.length - 1];

let timeSet: Set<string> | null = null;
/** Words of time: este, tavaly, hétfőn is case-marked anyway; minden nap, egész éjjel. */
function timeWord(low: string): boolean {
  timeSet ??= new Set([
    ...allItems.filter((i) => (i.tags ?? []).some((t) => ["time", "day", "month", "season", "daytime"].includes(t))).map((i) => i.hu.toLowerCase()),
    ...["ma", "holnap", "tegnap", "most", "mindig", "soha", "akkor", "aztán", "először", "utána", "végül", "régen", "nap", "hét", "év", "hónap", "óra", "perc", "percig", "éve", "napja", "hete", "órája"],
  ]);
  return timeSet.has(low);
}

/** A word in the nominative: a pronoun, a noun in its dictionary form or plural, a name. */
function nominative(chunk: Tok[], sentenceStart: boolean): boolean {
  const head = headOf(chunk);
  if (chunk.some((t) => POSTPOS.has(t.low) && t.low !== "is" && t.low !== "sem" && t.low !== "pedig")) return false;
  // Minden nap, egész este say when; a munkaidő is a subject.
  if (timeWord(head.low) && !DEF_ART.has(chunk[0].low)) return false;
  if (NOM_PRON.has(head.low)) return true;
  if (head.low === "távol") return false;
  if (nouns().has(head.low)) return true;
  const pl = head.low.match(/^(.+?)(?:[aoeö]?k)$/);
  if (pl && nouns().has(pl[1])) return true;
  // After a/az, a word without a case ending: a fejem, a szomszédék.
  if (DEF_ART.has(chunk[0].low) && chunk.length > 1 && !caseMarked(head.low) && !accusative(head.low)) return true;
  // A name: capitalised mid-sentence and not inflected for a case.
  return !sentenceStart && /^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(head.w) && !/(ban|ben|ba|be|ból|ből|ra|re|ról|ről|nak|nek|val|vel|hoz|hez|höz|nál|nél|tól|től|on|en|ön|ig|ért|t|n)$/.test(head.low);
}

/** Adjective or noun without an article: the predicate of "be" (fáradt vagyok, orvos vagyok). */
function predicate(chunk: Tok[]): boolean {
  const head = headOf(chunk);
  return !chunk.some((t) => ARTICLES.has(t.low) || POSTPOS.has(t.low)) && !caseMarked(head.low) && !accusative(head.low) && (adjectiveLike(head.low) || nouns().has(head.low) || compound(head.low) || possessed(head.low));
}

const words = (ts: Tok[]) => ts.map((t) => t.w).join(" ");
const COPULA_12 = new Set(["vagyok", "vagy", "vagyunk", "vagytok", "voltam", "voltál", "voltunk", "voltatok", "leszek", "leszel", "leszünk", "lesztek"]);
const COPULA_12_PRES = new Set(["vagyok", "vagy", "vagyunk", "vagytok"]);
/** Third-person forms of lenni: "there is, was, will be". */
const BE: Record<string, string> = { van: "є", vannak: "є", volt: "було", voltak: "було", lesz: "буде", lesznek: "буде" };
const REQUEST = /^(kérek|kérünk|kérnék|kérnénk|kérem|kérnél|szeretnék|szeretnénk|szeretném)$/;
/** Words that open a clause without being its topic or focus: Sajnos, Bárcsak, Másrészt. */
const LEADS = new Set(["bárcsak", "talán", "vajon", "hátha", "sajnos", "szerencsére", "remélhetőleg", "persze", "természetesen", "egyébként", "másrészt", "egyrészt", "viszont", "ugyanakkor", "tehát", "így", "mégis", "azonban", "különben", "ráadásul", "végül", "szóval", "hát", "nos", "na", "szerintem", "valószínűleg", "biztosan", "általában", "elméletileg", "gyakorlatilag", "statisztikailag", "őszintén", "igazából", "tulajdonképpen", "amúgy", "kérlek", "kérem", "légyszi", "mellesleg", "valóban", "mindenesetre", "egyszóval"]);
/** Leads of two words: Végül is, Őszintén szólva. */
const LEAD_TAIL: Record<string, string> = { végül: "is", őszintén: "szólva", egyébként: "is", amúgy: "is" };
const PLACE_WORDS = new Set(["itt", "ott", "otthon", "bent", "kint", "odakint", "fent", "lent", "közel", "messze", "hol", "merre", "itthon", "mindenhol", "sehol", "valahol"]);
const PLACE_POST = new Set(["előtt", "mögött", "mellett", "alatt", "fölött", "felett", "között", "körül", "végén", "elején", "szemben", "kívül", "belül"]);
const TIME_POST = new Set(["után", "múlva", "óta", "közben", "során", "idején", "előtt"]);
/** Weather, the hour and the day: Hideg van, Fél hat van, Szép idő van. */
const TIMELY = new Set(["óra", "fok", "idő", "ünnep", "késő", "korán", "meleg", "hideg", "hűvös", "sötét", "világos", "dél", "éjfél", "este", "reggel", "éjjel", "éjszaka", "tél", "nyár", "ősz", "tavasz"]);

/** When something happens: ma, márciusban, jövő héten, a munka után. */
function timeLike(c: Tok[]): boolean {
  const last = c[c.length - 1].low;
  const h = headOf(c).low;
  const stems = [h, h.replace(/(ban|ben|on|en|ön|ig|kor|ra|re|tól|től)$/, ""), h.replace(/n$/, ""), h.replace(/án$/, "a").replace(/én$/, "e"), ...c.map((t) => t.low).filter((w) => /(kor|század)$/.test(w))];
  if (caseMarked(h) && stems.some((w) => /(ős|bronz|vas|réz|kő|közép|új)kor$|század$/.test(w))) return true;
  // edzés előtt, munka előtt: an event, so a time.
  if (last === "előtt" && (/(ás|és)$/.test(h) || ["munka", "felvétel", "vihar", "vizsga", "műtét"].includes(h))) return true;
  if (stems.some(timeWord) || h === "héten" || h === "hetente" || /^(évente|havonta|naponta|félévente|negyedévente|naponként|óránként)$/.test(h)) return !(last in POST_UA) || TIME_POST.has(last) || last === "alatt" || last === "belül" || last === "között";
  return TIME_POST.has(last) && last !== "előtt";
}
/** Where: a portán, itt, a bank mellett, két kilométerre. */
function placeLike(c: Tok[]): boolean {
  const last = c[c.length - 1].low;
  const h = headOf(c).low;
  if (PLACE_WORDS.has(h) || h === "nálam" || h === "nálunk") return true;
  if (timeLike(c) || LEADS.has(h) || (DEMONSTRATIVE.has(c[0].low) && nominative(c, true))) return false;
  if (PLACE_POST.has(last)) return true;
  if (c.some((t) => isNumeral(t.low)) && /(méter|centi|kilométer)re$/.test(h)) return true;
  return !(last in POST_UA) && caseMarked(h) && /(ban|ben|on|en|ön|n|nál|nél)$/.test(h) && !adverb(h);
}
/** What question a phrase answers, for the note on van: де, коли, як, з чого. */
function asks(c: Tok[]): string {
  const h = headOf(c).low;
  if (timeLike(c)) return "коли";
  if (placeLike(c)) return "де";
  if (/(ból|ből)$/.test(h)) return "з чого";
  if (/(nak|nek)$/.test(h)) return "для чого";
  return "як";
}

function verbLabel(ts: Tok[], v: VerbAt): string {
  const form = ts[v.i].w.toLowerCase() === ts[v.i].w ? ts[v.i].w : ts[v.i].low;
  const shown = v.prefixAt >= 0 ? `${form} … ${ts[v.prefixAt].low}` : form;
  if (v.hit.verb === "lehet" && !infinitiveIn(ts)) return `${shown} («${MAY_BE[form] ?? v.hit.ua}»)`;
  if (QUOTED.has(v.hit.verb)) return `${shown} («${v.hit.ua}»)`;
  let ua = sense(v.hit.verb, v.hit.ua, ts);
  if (v.hit.verb === "szeretni" && v.hit.slot?.tense === "cond") ua = "хотіти б";
  if (v.hit.verb === "tudni") ua = infinitiveIn(ts) ? "могти, вміти" : "знати";
  return `${shown} (${v.hit.verb}${ua ? ` «${ua}»` : ""})`;
}

const NO_QWORD = "Питання без питального слова: порядок як у відповіді, різниця лише в інтонації.";
const VAN_TIME = "Про час, день і погоду van («є») кажуть завжди, хоч українською його нема.";
/** Whose it is, by the possessive ending: kedvem — у мене. */
const WHOSE: [RegExp, string][] = [
  [/(unk|ünk|nk)$/, "у нас є"],
  [/(tok|tek|tök)$/, "у вас є"],
  [/(uk|ük|ik)$/, "у них є"],
  [/m$/, "у мене є"],
  [/d$/, "у тебе є"],
  [/[aei]$/, "у нього чи неї є"],
];
/** szükségem, szükséged…: кому потрібно. */
const NEEDS: Record<string, string> = { szükségem: "мені", szükséged: "тобі", szüksége: "йому, їй, Вам", szükségünk: "нам", szükségetek: "вам", szükségük: "їм" };

/** A subject after the verb: Esik az eső, Fáj a fejem, Szivárog a sűrített levegő, Jön Péter. */
function subjectAfter(ts: Tok[], i: number, hit: Hit): string | null {
  const after = ts.slice(i + 1);
  // Begipszelték a lábam.: a definite verb has an object, and without -t in the clause that is it.
  if (hit.slot?.def && hit.verb !== "megérni" && !after.some((t) => accusative(t.low))) return null;
  for (let k = 0; k < after.length; k++) {
    const t = after[k];
    if (t.low === "mindenem") return t.w;
    if (/^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(t.w) && !caseMarked(t.low)) return t.w;
    if (!DEF_ART.has(t.low)) continue;
    let e = k + 1;
    while (e < after.length && !ARTICLES.has(after[e].low) && !POSTPOS.has(after[e].low) && !after[e - 1].pause && !CONJ.has(after[e].low)) e++;
    const span = after.slice(k, e);
    if (POSTPOS.has(after[e]?.low ?? "")) continue;
    const first = chunks(span)[0];
    const head = first[first.length - 1];
    // a nap: the sun, not the day.
    const sun = head.low === "nap" && ["sütni", "ragyogni", "felkelni", "lemenni"].includes(hit.verb);
    if (first.length > 1 && !caseMarked(head.low) && !accusative(head.low) && (!timeWord(head.low) || sun)) return words(first);
  }
  return null;
}

/** «на початку: про що мова» for the subject or the object, «де», «коли» for the rest. */
function topicText(ts: Tok[], person: string): string {
  const cs = chunks(ts);
  const subject = (c: Tok[]) => person.startsWith("3") && !timeLike(c) && nominative(c, c[0] === ts[0]);
  const about = cs.some((c) => !(c[c.length - 1].low in POST_UA) && (subject(c) || accusative(headOf(c).low)));
  // gyakran, még say how often, not when: left out unless they are all there is.
  const kinds = cs.filter((c) => cs.length === 1 || !(c.length === 1 && c[0].low in LIGHT)).map((c) => (timeLike(c) ? "коли" : placeLike(c) ? "де" : ""));
  const kind = about ? "про що мова" : kinds.every(Boolean) ? [...new Set(kinds)].join(" і ") : "";
  return `${upper(words(ts))} — на початку${kind ? `: ${kind}` : ""}.`;
}

/** Third-person lenni: what stands before it says why "є" is there at all (Ukrainian usually drops it). */
function beNote(ts: Tok[], v: VerbAt, end: string): string[] {
  const out: string[] = [];
  const t = ts[v.i];
  const is = BE[t.low];
  const now = is === "є";
  const before = ts.slice(0, v.i);
  const cs = chunks(before);
  const after = chunks(ts.slice(v.i + 1));
  const bare = (c: Tok[]) => {
    const h = headOf(c).low;
    return !DEF_ART.has(c[0].low) && !DEMONSTRATIVE.has(c[0].low) && !(h in NEEDS) && !placeLike(c) && !timeLike(c) && !NOT_OWNED.has(h) && !infinitiveAt(headOf(c)) && !(c[c.length - 1].low in POST_UA) && (isNoun(h) || compound(h) || possessed(h) || (!caseMarked(h) && !adjectiveLike(h) && !accusative(h)));
  };
  const what = after.find(bare);
  const need = after.map((c) => headOf(c).low).find((h) => h in NEEDS);
  const have = (h: string) => WHOSE.find(([re]) => re.test(h))?.[1] ?? "у когось є";

  if (!before.length) {
    const mine = what && owned(headOf(what).low) ? ` Річ із присвійним закінченням + van — «${have(headOf(what).low)}».` : "";
    if (what && end === "?") out.push(`Питання «чи ${is} …?» починають з ${t.low}, далі — що саме: ${words(what)}.${mine}`);
    else if (what) out.push(`${upper(t.low)} («${is}») — на початку, далі — що саме ${is}: ${words(what)}.${mine}`);
    else out.push(end === "?" ? NO_QWORD : `«${upper(is)}» — на початку: так кажуть, що щось ${is}.`);
    return out;
  }
  const focus = cs[cs.length - 1];
  const rest = cs.slice(0, -1).flat();
  const h = headOf(focus).low;
  const topic = () => rest.length && out.push(topicText(rest, "3sg"));

  if (need) {
    out.push(`Просто перед дієсловом — ${words(focus)}: на ньому наголос. ${upper(need)} van + -ra/-re — «${NEEDS[need]} потрібно …».`);
    topic();
    return out;
  }
  const idiom = /^igaz(am|ad|a|unk|atok|uk)$/.test(h) ? `${upper(h)} van — сталий вислів: «мати рацію».` : /^jog(om|od|a|unk|otok|uk)$/.test(h) ? `${upper(h)} van — «мати право».` : "";
  if (idiom) {
    out.push(`Просто перед дієсловом — ${words(focus)}. ${idiom}`);
    topic();
    return out;
  }
  // Minden műszakban van képzett elsősegélynyújtó.: van stands before what there is.
  if (what && !owned(h) && (placeLike(focus) || timeLike(focus) || h in LIGHT || focus.some((u) => u.low === "is"))) {
    out.push(`${upper(t.low)} («${is}») стоїть перед тим, що саме ${is}: ${words(what)}.`, topicText(before, "1sg"));
    return out;
  }
  if (h === "benne") {
    out.push(`Просто перед дієсловом — ${words(focus)}: на ньому наголос. Benne van — «є в ньому», про ціну — «входить».`);
    topic();
    return out;
  }
  const adjective = (adjectives().has(h) || adjEnding(h)) && !nouns().has(h);
  const clock = /^(fél|negyed|háromnegyed)$/.test(focus[0].low) && focus.length > 1;
  if (!rest.some((u) => DEF_ART.has(u.low)) && !after.some((c) => DEF_ART.has(c[0].low)) && (TIMELY.has(h) || clock || (timeWord(h) && !placeLike(focus) && !/n$/.test(h)) || (now && adjective))) {
    out.push(`Просто перед дієсловом — ${words(focus)}.${now ? ` ${VAN_TIME}` : ""}`);
    topic();
    return out;
  }
  // A subject elsewhere (A krajcár váltópénz volt, Jó volt a kirándulás): what or what kind it was.
  const subject = after.some((c) => DEF_ART.has(c[0].low) && nominative(c, false)) || cs.slice(0, -1).some((c) => nominative(c, true) && (DEF_ART.has(c[0].low) || NOM_PRON.has(headOf(c).low)) && !timeLike(c));
  if (owned(h) && !placeLike(focus) && !timeLike(focus) && !(rest.length + focus.length > 1 && /^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(headOf(focus).w)) && !/^[A-ZÁÉÍÓÖŐÚÜŰ]\S* [A-ZÁÉÍÓÖŐÚÜŰ]/.test(words(focus))) {
    out.push(`Просто перед дієсловом — ${words(focus)}: річ із присвійним закінченням + ${t.low} — «${have(h)}».`);
    const owner = rest.length && /n[ae]k$/.test(rest[rest.length - 1].low);
    if (owner) out.push(`${words(rest)} — на початку, з -nak/-nek: у кого чи в чого.`);
    else topic();
    return out;
  }
  if (!(h in STATE) && !placeLike(focus) && !timeLike(focus) && !caseMarked(h) && ((subject && predicate(focus)) || (!now && adjective))) {
    out.push(`Яким чи чим — ${words(focus)} — стоїть просто перед дієсловом.`);
    topic();
    return out;
  }
  if (bare(focus) && !DEF_ART.has(focus[0].low) && !(h in STATE)) {
    out.push(`Просто перед дієсловом — ${words(focus)}: що саме ${is}.`);
    topic();
    return out;
  }
  out.push(`Просто перед дієсловом — ${words(focus)}: на ньому наголос.`);
  topic();
  if (now && !nominative(focus, true)) out.push(`Van («є») тут потрібне: без нього кажуть лише, хто це чи який (Ő fáradt — «Він утомлений»), а тут — ${asks(focus)}.`);
  return out;
}
/** How things are, with van: Tele van a busz, Minden rendben van. */
const STATE: Record<string, true> = { tele: true, jól: true, rosszul: true, jobban: true, így: true, úgy: true, készen: true, rendben: true, nyitva: true, zárva: true, együtt: true, egyedül: true };

/** nincs: what there is not. */
function nincsNote(ts: Tok[], v: VerbAt, person: string): string[] {
  const t = ts[v.i];
  const before = ts.slice(0, v.i);
  const after = chunks(ts.slice(v.i + 1));
  const what = after.find((c) => !DEF_ART.has(c[0].low) && !placeLike(c) && !infinitiveAt(headOf(c)) && !NOT_OWNED.has(headOf(c).low));
  const neg = before.find((u) => u.low in NEG_WORDS);
  if (neg) return [`${upper(neg.low)} + ${t.low}: заперечень два, як і в українській («жодного … нема»).`, `Просто перед дієсловом — ${words(before)}.`];
  if (!before.length) return [what ? `${upper(t.low)} — на початку, далі — чого нема: ${words(what)}.` : "«Нема» — на початку: так кажуть, що чогось немає."];
  return [what ? `${upper(t.low)} стоїть перед тим, чого нема: ${words(what)}.` : `Дієслово — після того, про що мова.`, topicText(before, person)];
}

/** The note for one clause with its verb. */
function clauseNote(clause: Tok[], v0: VerbAt, end: string): string[] {
  const out: string[] = [];
  // Sajnos, Bárcsak, Másrészt: said first, outside the order of the rest.
  let lead = 0;
  while (lead < v0.i && LEADS.has(clause[lead].low) && !(clause[lead].low === "így" && lead + 1 === v0.i) && !(clause[lead].low === "végül" && clause[lead + 1]?.low !== "is")) {
    lead += LEAD_TAIL[clause[lead].low] === clause[lead + 1]?.low && lead + 1 < v0.i ? 2 : 1;
  }
  const ts = clause.slice(lead);
  const v: VerbAt = { ...v0, i: v0.i - lead, prefixAt: v0.prefixAt >= 0 ? v0.prefixAt - lead : -1 };
  const leadNote = lead ? `${upper(words(clause.slice(0, lead)))} — вставне слово на початку.` : "";
  const before = ts.slice(0, v.i);
  const t = ts[v.i];
  const hit = v.hit;
  const slot = hit.slot!;
  const split = v.prefixAt >= 0 ? ts[v.prefixAt].low : null;
  const infAfter = infinitiveIn(ts.slice(v.i + 1).filter((_, k) => v.i + 1 + k !== v.prefixAt));
  const infBefore = infinitiveIn(before);
  const inf = infAfter ?? infBefore;
  const participate = inf?.hit.verb === "venni" && ts.some((u) => u.low === "részt");
  const infUa = inf ? sense(inf.hit.verb, inf.hit.ua, ts) : "";
  const infText = !inf ? "" : participate ? "részt venni («брати участь»)" : `${inf.t.low}${infUa ? ` («${infUa}»)` : ""}`;
  // How the verb (or tilos) is named inside a phrase: «перед дієсловом» / «перед tilos».
  const ins = hit.pred ? t.low : "дієсловом";
  const gen = hit.pred ? t.low : "дієслова";
  const last = before[before.length - 1];
  const third = slot.person.startsWith("3");
  // Hol írjam alá?, Segítsek?: an imperative form in a question asks for advice.
  const advice = slot.tense === "imp" && end === "?" && !hit.pred ? `Форма наказового способу (${t.low}) в питанні — «${{ "1sg": "мені", "2sg": "тобі", "3sg": "йому, їй", "1pl": "нам", "2pl": "вам", "3pl": "їм" }[slot.person]} …?»: так просять поради чи дозволу.` : "";
  const done = () => [...out, advice, leadNote].filter(Boolean);
  const topicOf = (cs: Tok[][]) => {
    const rest = cs.slice(0, -1).flat();
    if (rest.length) out.push(topicText(rest, slot.person));
  };

  // részt venni «брати участь»: részt stands before the verb like a prefix.
  if (hit.verb.endsWith("venni") && ts.some((u) => u.low === "részt") && !infAfter) {
    out.push(`Дієслово — ${t.low} (részt venni «брати участь»).`);
    if (last?.low === "részt") {
      out.push("Részt — частина звороту: стоїть просто перед дієсловом, як префікс.");
      if (before.length > 1) out.push(topicText(before.slice(0, -1), slot.person));
    } else if (before.length) out.push(`Просто перед ним — ${words(before)}: на ньому наголос, тому részt — після дієслова.`);
    return done();
  }
  // jelen lenni «бути присутнім».
  if (last?.low === "jelen" && hit.verb === "lenni") {
    out.push(`Дієслово — ${t.low} (jelen lenni «бути присутнім»). Jelen — частина звороту: стоїть просто перед дієсловом, як префікс.`);
    if (before.length > 1) out.push(topicText(before.slice(0, -1), slot.person));
    return done();
  }

  // le van zárva, sárga vonallal van jelölve, nincs bizonyítva: van with a form in -va/-ve says what state something is in.
  const state = hit.verb === "lenni" || hit.verb === "nincs" ? ts.slice(v.i + 1).find((u) => /(va|ve)$/.test(u.low) && (u.low.length >= 5 || u.low === "írva") && !known(u.low)) : undefined;
  if (state) {
    const no = hit.verb === "nincs";
    out.push(`Дієслово — ${verbLabel(ts, v)}.`, `Стан після дії: ${t.low} + ${state.low} — форма на -va/-ve (${no ? "«не зроблений»" : "«зроблений»"}).`);
    if (last && SEP_SET.has(last.low)) {
      out.push(`Префікс ${last.low} стоїть перед ${t.low}, а ${state.low} — після: ${last.low} ${t.low} ${state.low}.`);
      if (before.length > 1) out.push(topicText(before.slice(0, -1), slot.person));
    } else if (before.length && no) out.push(topicText(before, slot.person));
    else if (before.length) {
      const cs = chunks(before);
      out.push(`Просто перед дієсловом — ${words(cs[cs.length - 1])}: на ньому наголос.`);
      topicOf(cs);
    }
    return done();
  }

  const future = hit.verb === "fogni" && !!inf;
  if (future) out.push(`Майбутній час: ${t.low} + інфінітив ${infText}.`);
  else if (hit.pred) out.push(`Особової форми дієслова нема: ${t.low} «${hit.ua}» + інфінітив ${infText}.`);
  else {
    out.push(`Дієслово — ${verbLabel(ts, v)}.`);
    if (infAfter) out.push(`Після нього — інфінітив ${infText}.`);
  }

  const qi = before.findIndex((u) => QUESTION.has(u.low));
  // A prefix of the infinitive before kell, akar, szeretne, tud, fog: meg kell nézni, el fogok menni.
  const infPre = inf ? splitPrefix(inf.hit.verb)[0] : "";
  const climbing = !!last && SEP_SET.has(last.low) && !!infAfter && !(last.low === "ki" && end === "?") && !(last.low in POST_UA && before.length > 1) && (!infPre || infPre === last.low);
  if (climbing && !hit.pred && !future) out.splice(out.length - 1, 1);
  const question = qi >= 0 && !(before[qi].low === "ki" && qi === before.length - 1 && infAfter && end !== "?") && !(before[qi].low === "mi" && slot.person === "1pl") && !(qi === 0 && before[0].low === "mi" && before.length > 1 && !QUESTION.has(before[1].low) && end !== "?");

  if (slot.tense === "imp" && !hit.pred && !question && end !== "?") {
    const after = split ? (v.prefixAt === v.i + 1 ? "одразу після нього" : "після нього") : "";
    if (!before.length) out.push(`Наказ починається з дієслова${split ? `, префікс ${split} — ${after}` : ""}.`);
    else if (last && NEG.has(last.low)) {
      out.push(`Заборона: ${last.low} просто перед дієсловом${split ? `, префікс ${split} — ${after}` : ""}.`);
      const neg = before.slice(0, -1).find((u) => u.low in NEG_WORDS);
      if (neg) out.push(`${upper(neg.low)} + ${last.low}: заперечень два, як і в українській («${NEG_WORDS[neg.low]} …»).`);
      const rest = before.slice(0, -1).filter((u) => !(u.low in NEG_WORDS));
      if (rest.length) out.push(topicText(rest, slot.person));
    } else {
      const cs = chunks(before);
      const c = cs[cs.length - 1];
      if (third && nominative(before, true) && cs.length === 1) out.push(`Про кого чи що мова — ${words(before)} — на початку, далі дієслово${split ? `, префікс ${split} — ${after}` : ""}.`);
      else if (cs.length === 1 && (timeLike(c) || c[c.length - 1].low in POST_UA)) out.push(`${words(before)} — на початку: коли чи за якої умови. Далі дієслово${split ? `, префікс ${split} — ${after}` : ""}.`);
      else {
        out.push(`Просто перед дієсловом — ${words(c)}: на ньому наголос.${split ? ` Префікс ${split} у наказі — після дієслова.` : ""}`);
        topicOf(cs);
      }
    }
    return done();
  }

  if (!before.length) {
    if (hit.verb === "nincs") out.push(...nincsNote(ts, v, slot.person));
    else if (t.low in BE) out.push(...beNote(ts, v, end));
    else if (future) out.push(`Речення починається з ${t.low}: хто діє, видно із закінчення (${WHO[slot.person] ?? PRONOUN_UA[slot.person]}).`);
    else if (hit.pred) out.push(end === "?" ? NO_QWORD : `${upper(t.low)} — першим, далі інфінітив і те, що до нього належить.`);
    else if (end === "?") out.push(NO_QWORD);
    else if (REQUEST.test(t.low)) out.push(t.low.startsWith("szeret") ? `Бажання так і починають: спершу ${t.low}, потім те, чого хочуть.` : "Прохання так і починають: спершу дієслово, потім те, що просять.");
    else {
      const subj = third ? subjectAfter(ts, v.i, hit) : null;
      if (subj) out.push(`Новина тут — сама дія, тому дієслово першим, а хто чи що діє — ${subj} — після нього.`);
      else if (QUOTED.has(hit.verb)) out.push(`${upper(t.low)} — першим, далі — що саме.`);
      else out.push(`Хто діє, видно із закінчення (${WHO[slot.person] ?? PRONOUN_UA[slot.person]}), тому займенника нема, і речення починається з дієслова.`);
    }
    if (split) out.push(`Префікс ${split} — після дієслова.`);
    return done();
  }

  if (question) {
    const q = before.slice(qi);
    out.push(`Питальне ${q.length > 1 ? "слово з тим, до чого воно належить," : "слово"} — ${words(q)} — стоїть просто перед ${ins}${split ? `, тому префікс ${split} — після ${gen}` : ""}.`);
    if (qi > 0) out.push(topicText(before.slice(0, qi), slot.person));
    return done();
  }

  if (climbing) {
    const base = infAfter.hit.verb.startsWith(last.low) && infPre ? infAfter.hit.verb : `${last.low}${infAfter.hit.verb}`;
    const ua = (lex().get(base) ?? []).find((h) => !h.slot)?.ua || GLOSS[base];
    out.push(`Інфінітив — ${base}${ua ? ` («${ua}»)` : ""}, і він розділений: префікс ${last.low} — перед ${t.low}, решта — після (${last.low} ${t.low} ${infAfter.t.low}). Так кажуть, коли наголосом нічого не виділено.`);
    if (before.length > 1) out.push(topicText(before.slice(0, -1), slot.person));
    return done();
  }

  if (last && NEG.has(last.low)) {
    out.push(`Заперечення ${last.low} — просто перед ${future ? t.low : ins}${split ? `, тому префікс ${split} — після ${gen}` : ""}.`);
    const neg = before.slice(0, -1).find((u) => u.low in NEG_WORDS);
    if (neg) out.push(`${upper(neg.low)} + ${last.low}: заперечень два, як і в українській («${NEG_WORDS[neg.low]} …»).`);
    let rest = before.slice(0, -1).filter((u) => !(u.low in NEG_WORDS));
    const yet = rest[rest.length - 1]?.low;
    if (yet === "még" || yet === "már") {
      out.push(`${upper(yet)} ${last.low} — «${yet === "még" ? "ще не" : "вже не"}».`);
      rest = rest.slice(0, -1);
    }
    if (rest.length) out.push(topicText(rest, slot.person));
    return done();
  }

  // cserélni kell, esni fog, úszni tanul: an infinitive without a prefix goes right before the finite verb.
  if (infBefore && last === infBefore.t && !infAfter) {
    const [pre] = splitPrefix(infBefore.hit.verb);
    if (!pre || !infBefore.hit.attached) out.push(`Інфінітив ${infText} — просто перед ${t.low}: так кажуть, коли в нього нема префікса й нічого не виділено.`);
    else out.push(`Просто перед ${t.low} — інфінітив ${infText}: на ньому наголос.`);
    if (before.length > 1) out.push(topicText(before.slice(0, -1), slot.person));
    return done();
  }
  if (hit.verb === "nincs") {
    out.push(...nincsNote(ts, v, slot.person));
    return done();
  }

  let cs = chunks(before);
  // A kutatás még folyik; Mindig elkésik: még, már, mindig lean on the verb, the stress is elsewhere.
  const light = cs[cs.length - 1].length === 1 && last.low in LIGHT ? last.low : null;
  if (light && !(t.low in BE)) {
    const rest = before.slice(0, -1);
    if (!rest.length) out.push(`${upper(light)} («${LIGHT[light]}») — на початку, одразу за ним дієслово.`);
    else {
      out.push(`${upper(light)} («${LIGHT[light]}») — просто перед дієсловом, бо належить до нього.`, topicText(rest, slot.person));
    }
    if (hit.attached && !hit.pred) out.push(`Префікс ${hit.attached} — разом із дієсловом: наголосом перед ним нічого не виділено.`);
    else if (split) out.push(`Префікс ${split} — після дієслова.`);
    return done();
  }
  if (t.low in BE && !hit.pred) {
    out.push(...beNote(ts, v, end));
    return done();
  }

  // The prefix stays on the verb: nothing before it is stressed, so the words before are the topic.
  if (hit.attached && !hit.pred) {
    out.push(`${topicText(before, slot.person)} Префікс ${hit.attached} — разом із дієсловом: наголосом перед ним нічого не виділено.`);
    return done();
  }

  // Nem ezt rendeltem.: nem goes with the stressed word, not with the verb.
  const negated = cs.length > 1 && cs[cs.length - 2].length === 1 && NEG.has(cs[cs.length - 2][0].low);
  if (negated) cs = [...cs.slice(0, -2), [...cs[cs.length - 2], ...cs[cs.length - 1]]];
  const focus = cs[cs.length - 1];
  const topic = cs.slice(0, -1).flat();
  if (negated || (focus.length > 1 && NEG.has(focus[0].low))) {
    out.push(`Просто перед ${ins} — ${words(focus)}: ${focus[0].low} стоїть перед тим, що заперечує («не це, а щось інше»)${split ? `, тому префікс ${split} — після ${gen}` : ""}.`);
    if (topic.length) out.push(topicText(topic, slot.person));
    return done();
  }
  const startsSentence = focus[0] === before[0];
  const head = headOf(focus);
  const pronoun = focus.length === 1 && PRON_PERSON[head.low] === slot.person;
  if (pronoun && !hit.pred) {
    out.push(`Просто перед дієсловом — ${words(focus)}: займенник кажуть лише тоді, коли він важливий («саме ${/^(ön|maga|önök|maguk)$/.test(head.low) ? "Ви" : PRONOUN_SAY[slot.person]}»), бо хто діє, видно із закінчення.${split ? ` Префікс ${split} — після дієслова.` : ""}`);
    if (topic.length) out.push(topicText(topic, slot.person));
    return done();
  }
  // Definite subjects open the sentence; a bare one (Sok hó esett, Erős szél fúj) is the news itself.
  const definite = focus.some((u) => DEF_ART.has(u.low)) || NOM_PRON.has(head.low) || focus[0].low === "minden" || /^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(startsSentence ? "" : head.w) || /(om|em|öm|am|m|unk|ünk)$/.test(possessed(head.low) ? head.low : "");
  if (third && !split && !hit.pred && definite && nominative(focus, startsSentence) && !COPULA_12.has(t.low) && !PRON_PERSON[head.low]) {
    out.push(`Про кого чи що мова — ${words(focus)} — на початку, далі дієслово.`);
    if (topic.length) out.push(`${words(topic)} — теж на початку, перед ним.`);
    return done();
  }
  if ((hit.verb === "lenni" || (hit.verb === "lehet" && !inf)) && predicate(focus)) {
    out.push(`Ким чи яким — ${words(focus)} — стоїть просто перед дієсловом.`);
    if (COPULA_12_PRES.has(t.low)) out.push("Для «я, ти, ми, ви» «є» кажуть обовʼязково, а для «він, вона» його пропускають: Ő fáradt — «Він утомлений».");
  } else if (hit.verb === "kell" && !inf) {
    out.push(`Просто перед ${t.low} — ${words(focus)}: що саме потрібно.`);
  } else {
    out.push(`Просто перед ${future ? t.low : ins} — ${words(focus)}: на ньому наголос${split ? `, тому префікс ${split} пішов після ${gen}` : ""}.`);
  }
  if (topic.length) out.push(topicText(topic, slot.person));
  return done();
}

/** Personal pronouns with the person of their verb: én vagyok, ő jön. */
const PRON_PERSON: Record<string, string> = { én: "1sg", te: "2sg", ő: "3sg", ön: "3sg", maga: "3sg", mi: "1pl", ti: "2pl", ők: "3pl", önök: "3pl", maguk: "3pl" };
/** Whose action a verb ending shows; the third person is also what sikerült, esik have. */
const WHO: Record<string, string> = { "3sg": "він / вона / воно" };
const PRONOUN_SAY: Record<string, string> = { "1sg": "я", "2sg": "ти", "3sg": "він чи вона", "1pl": "ми", "2pl": "ви", "3pl": "вони" };

export interface OrderAnalysis {
  note: string;
  /** Debug: the verb found in each clause. */
  verbs: string[];
}

export function analyseOrder(hu: string): OrderAnalysis {
  const all = tokens(hu);
  const end = hu.trim().match(/[.!?]$/)?.[0] ?? "";
  const exclaim = end === "!";
  const parts = clauses(all, exclaim);
  // A clause-opening conjunction is not part of the order inside the clause.
  const body = parts.map((c) => (c.length > 1 && CONJ.has(c[0].low) ? c.slice(1) : c));
  const isAside = (i: number) => parts[i].length <= 2 && parts[i].every((t) => ASIDE.has(t.low)) && parts[i + 1]?.[0].low !== "hogy";
  const found = body.map((c, i) => (isAside(i) ? null : findVerb(c, exclaim) ?? findPred(c)));
  const verbs = found.map((v, i) => (v ? body[i][v.i].low : "-"));
  const real = parts.map((_, i) => i).filter((i) => found[i]);
  const asides = parts.map((_, i) => i).filter(isAside).map((i) => words(parts[i]));
  const asideNote = asides.length ? `${asides.join(", ")} — окремо, через кому.` : "";
  if (!real.length) {
    const rest = parts.filter((_, i) => !isAside(i));
    return { note: [noVerbNote(rest, end), asideNote].filter(Boolean).join(" "), verbs };
  }
  if (real.length === 1) {
    const i = real[0];
    const notes = clauseNote(body[i], found[i]!, end);
    const link = i === 0 && body[i] !== parts[i] ? parts[i][0] : null;
    if (link) notes.push(`${link.w}${CONJ_UA[link.low] ? ` («${CONJ_UA[link.low]}»)` : ""} — на початку, звʼязує з попереднім реченням.`);
    // Fűben sok a kullancs, nézd át magad!: the other part has no verb to show.
    const other = parts.findIndex((_, k) => k !== i && !isAside(k));
    if (other >= 0) {
      const joint = CONJ.has(parts[other][0].low) && other > i ? parts[other][0].low : "";
      const part = parts[other];
      const contrast = other > i && part.some((t) => t.low === "nem");
      const colon = /:$/.test(part[part.length - 1].raw);
      notes.push(
        joint
          ? `Далі ${NO_COMMA.has(joint) ? "" : "кома й "}${joint} — ще одна частина, без дієслова.`
          : contrast
            ? `${upper(words(part))} — після коми, без дієслова: його вже названо в першій частині.`
            : QUESTION.has(part[0].low)
              ? `${words(part)} — друга частина з питальним словом, без дієслова: «є» там не кажуть.`
              : `${words(part)} — ${!colon && halves(body[other]) ? "окрема частина без дієслова: «є» там не кажуть" : `окремо, ${colon ? "перед двокрапкою" : "через кому"}`}.`,
      );
    }
    if (asideNote) notes.push(asideNote);
    return { note: notes.join(" "), verbs };
  }
  // The same verb twice (ha … kell, … kell) is named once.
  const label = (c: Tok[], v: VerbAt) => {
    const inf = v.hit.pred || QUOTED.has(v.hit.verb) || v.hit.verb === "fogni" ? infinitiveIn(c) : null;
    return `${v.hit.pred ? `${c[v.i].low} «${v.hit.ua}»` : verbLabel(c, v)}${inf ? ` + ${inf.t.low}` : ""}`;
  };
  const labels = [...new Set(real.map((i) => label(body[i], found[i]!)))];
  const sub = real.map((i) => parts[i]).find((c) => CONJ.has(c[0].low));
  const conj = sub?.[0].low ?? "";
  const count = real.length === 2 ? "два речення" : real.length === 3 ? "три речення" : "кілька речень";
  const asked = real.slice(1).map((i) => parts[i][0]).find((t) => QUESTION.has(t.low));
  const lead = !sub
    ? all.some((t) => t.stop)
      ? ""
      : asked
        ? `Друга частина починається з питального слова ${asked.low}, перед ним кома.`
        : "Частини розділяє кома."
    : sub === parts[real[0]]
      ? `Спершу частина з ${conj}, потім кома й головне речення.`
      : `Друга частина починається з ${conj}${NO_COMMA.has(conj) && !parts[real[0]].at(-1)!.pause ? "" : ", перед ним кома"}.`;
  return { note: [`Тут ${count}, у кожному своє дієслово: ${labels.join(", ")}.`, lead, asideNote].filter(Boolean).join(" "), verbs };
}

const COPULA = "Дієслова нема: «є» (van) перед прикметником чи іменником у теперішньому часі для «він, вона, воно, вони» не кажуть, як і в українській.";

/** Postpositions in a phrase: «mögött («за») — після іменника: a bank mögött». */
function postNote(ts: Tok[]): string | null {
  const k = ts.findIndex((t, i) => i > 0 && t.low in POST_UA);
  if (k < 0) return null;
  const p = ts[k].low;
  let s = k - 1;
  while (s > 0 && (ARTICLES.has(ts[s - 1].low) || adjectives().has(ts[s - 1].low) || PREMOD.has(ts[s - 1].low) || nouns().has(ts[s - 1].low) || ts[s - 1].low === "és")) s--;
  return `${p} («${POST_UA[p]}») — післяйменник: стоїть після іменника (${words(ts.slice(s, k + 1))}), а не перед ним, як прийменник в українській.`;
}

/** The two halves of a clause without a verb: what it is about and what is said about it. */
interface Halves {
  /** Where, when, under what condition — in front of both. */
  lead: Tok[];
  /** What it is about; empty when only the predicate is there (Kicsit túl sós). */
  subject: Tok[];
  said: Tok[];
  /** What is said comes first: Nagy a város. */
  saidFirst: boolean;
}

function halves(ts: Tok[]): Halves | null {
  const cs = verblessChunks(ts);
  const adverbial = (c: Tok[]) => {
    const h = headOf(c).low;
    if (c.some((t) => t.low in POST_UA)) return true;
    if (LEADS.has(c[0].low) || PLACE_WORDS.has(c[0].low)) return true;
    if (DEF_ART.has(c[0].low) || c.some((t) => isNumeral(t.low) && t.low !== "egy")) return caseMarked(h);
    return caseMarked(h) || (!known(h) && /(ilag|ileg|onta|ente|szor|szer|ször|ul|ül)$/.test(h)) || timeWord(h);
  };
  let a = 0;
  while (a < cs.length - 1 && adverbial(cs[a])) a++;
  const lead = cs.slice(0, a).flat();
  const core = cs.slice(a);
  if (!core.length) return null;
  const [c0, ...rest] = core;
  const isPred = (c: Tok[]) => predicate(c) && (adjectiveLike(headOf(c).low) || c.some((t) => isNumeral(t.low)));

  // Nagy a város. Kész a reggeli! Két hónap a felmondási idő. Kiadó a lakás?
  if (rest.length && isPred(c0) && DEF_ART.has(rest[0][0].low)) {
    // Jó a humora: humora only looks like a case form.
    const h = headOf(rest[0]).low;
    if (nominative(rest[0], false) || (/r[ae]$/.test(h) && !lead.length && rest.length === 1)) return { lead, subject: rest.flat(), said: c0, saidFirst: true };
  }
  // Ez a kedvenc dalom. — ez is the subject and the rest says what it is; Ez a kabát túl drága has its own predicate.
  if (!rest.length && DEMONSTRATIVE.has(c0[0].low) && c0.length > 1) return { lead, subject: c0.slice(0, 1), said: c0.slice(1), saidFirst: false };
  const person = c0.length === 1 ? PRON_PERSON[c0[0].low] : undefined;
  const definite = DEF_ART.has(c0[0].low) || NOM_PRON.has(c0[0].low) || DEMONSTRATIVE.has(c0[0].low);
  const last = headOf(core[core.length - 1]);
  if (rest.length && (!person || person.startsWith("3")) && !adverbial(c0)) {
    // Újratöltés szükséges, egyes oldószerek rákkeltőek: no article, so only before an adjective.
    if (definite || (!isPred(c0) && !NEG.has(c0[0].low) && adjectiveLike(last.low))) return { lead, subject: c0, said: rest.flat(), saidFirst: false };
  }
  // Nem kompatibilis a telefonommal. Kicsit túl sós. Hűvös helyen tárolandó.
  if (NEG.has(c0[0].low) || (isPred(c0) && !nouns().has(headOf(c0).low))) return { lead, subject: [], said: core.flat(), saidFirst: false };
  return null;
}

/** Verbless phrases whose note the rules cannot give: set phrases, a dropped van, answers and orders. */
const SPECIAL_NOTES: Record<string, string> = {
  "Köszönöm, ez minden.": "Дієслово — köszönöm (köszönni «дякувати»), окремо через кому. У другій частині дієслова нема: спершу про що мова — ez, потім що про це сказано — minden. «Є» (van) тут не кажуть.",
  "Régészeti céllal fémkeresőzni csak engedéllyel szabad.": "Особової форми дієслова нема: szabad «можна» + інфінітив fémkeresőzni («ходити з металошукачем»). Просто перед szabad — csak engedéllyel: саме за цієї умови. Те, про що мова, — Régészeti céllal fémkeresőzni — на початку.",
  "Tisztelt Kovács Úr!": "Звертання в листі, без дієслова: спершу tisztelt («шановний»), потім прізвище — Kovács, і лише тоді úr («пан»). В угорській úr, nő стоять після прізвища.",
  "Hány éves? Milyen korú?": "Два питання без дієслова: «є» (van) перед прикметником для «він, вона» не кажуть. Питальне слово — першим (hány, milyen), одразу за ним те, про що питають: éves («скільки років»), korú («якого віку»).",
  "Kelt: Budapest, 2026. május 3.": "Так датують документ: kelt («складено», від kelni) і двокрапка, потім місце, а дата — від більшого до меншого: рік, місяць, день.",
  "Két felnőtt és egy gyerek.": "Коротка фраза без дієслова: дві пари «число + іменник» через és («і»). Після числа іменник — в однині: két felnőtt, не felnőttek.",
  "Felejthetetlen élmény volt.": "Дієслово — volt (lenni «бути»). Чим це було — felejthetetlen élmény — стоїть просто перед дієсловом. Про що мова, зрозуміло з розмови, тому слова «це» нема.",
  "Lesz, ami lesz.": "Сталий вислів «буде що буде»: двічі дієслово lesz (lenni «бути» в майбутньому). Ami («що») починає другу частину, перед ним кома.",
  "Az oltóanyag por, hab vagy gáz lehet.": "Дієслово — lehet («може бути»). Чим може бути — por, hab vagy gáz — перелік просто перед дієсловом, перед останнім словом vagy («або»). Az oltóanyag — на початку: про що мова.",
  "Kézi anyagmozgatásnál hajlított térddel, egyenes háttal emelünk.": "Дієслово — emelünk (emelni «піднімати»). Просто перед ним — hajlított térddel, egyenes háttal: як саме, на цьому наголос. Kézi anyagmozgatásnál — на початку: коли.",
  "A földből előkerült régészeti lelet állami tulajdon.": "Дієслова нема: «є» (van) перед іменником для «він, вона, воно, вони» не кажуть. Спершу про що мова — a földből előkerült régészeti lelet, потім що про це сказано — állami tulajdon. Előkerült тут — «знайдений», означення до lelet, а не дієслово речення.",
  "Régészeti lelet az 1711 előtt készült tárgy.": "Дієслова нема: «є» (van) перед іменником для «він, вона, воно, вони» не кажуть. Спершу головне — régészeti lelet, потім про що мова — az 1711 előtt készült tárgy. Készült тут — «виготовлений», означення до tárgy.",
  "Az intézkedés célja, hogy megakadályozza az ismétlődést.": "У першій частині дієслова нема: «є» (van) перед іменником для «він, вона, воно» не кажуть. Друга починається з hogy («щоб»), і в ній дієслово — megakadályozza (megakadályozni «запобігти») — стоїть першим, потім чому — az ismétlődést (-t).",
  "El se hiszem!": "Дієслово — hiszem (elhinni «повірити»). Заперечення se («навіть не») — просто перед ним, а префікс el від elhinni стоїть ще перед se: так підсилюють «навіть повірити не можу».",
  "Vége a műszaknak.": "Дієслова нема: van («є») тут не кажуть (Vége van a műszaknak). Спершу головне — vége («кінець»), потім чому кінець — a műszaknak з -nak.",
  "Kár érte az autót.": "Дієслово — érte (érni «торкатися, спіткати»). Просто перед ним — kár («шкода»): дослівно «шкода спіткала авто», тому az autót — у знахідному відмінку (-t).",
  "Mínusz tíz fok.": "Коротка фраза без дієслова: спершу mínusz і число, потім fok. Після числа іменник — в однині: tíz fok, не fokok.",
  "Gyalog tíz perc.": "Коротка фраза без дієслова: спершу як — gyalog («пішки»), потім скільки — tíz perc. Після числа іменник — в однині: perc, не percek.",
  "Egy csipet só.": "Коротка фраза без дієслова: спершу скільки — egy csipet («дрібка»), потім чого — só. «Чого» — без закінчення: só, а не «солі».",
  "Engedély nélkül tilos.": "Дієслова нема: tilos («заборонено») обходиться без нього. Перед ним — за якої умови: engedély nélkül, і nélkül («без») стоїть після іменника.",
  "Egyenesen előre, aztán balra.": "Дієслово мають на увазі (menjen «ідіть»), але не кажуть. Спершу куди тепер — egyenesen előre, після коми — aztán («потім») і куди далі.",
  "Egyenesen tovább, aztán balra.": "Дієслово мають на увазі (menjen «ідіть»), але не кажуть. Спершу куди тепер — egyenesen tovább, після коми — aztán («потім») і куди далі.",
  "Budapest a főváros.": "Дієслова нема: «є» (van) для «він, вона, воно, вони» перед іменником не кажуть, як і в українській. Спершу Budapest, потім що це — a főváros.",
  "Naponta háromszor, étkezés után.": "Коротка фраза без дієслова: спершу як часто — naponta háromszor («тричі на день»), після коми — коли: étkezés után, і után («після») стоїть після іменника.",
  "Beadandó dokumentumok listája.": "Коротка фраза без дієслова: спершу чого — beadandó dokumentumok, потім що — listája («список») з присвійним закінченням -ja. Beadandó — «який треба подати» (-andó/-endő).",
  "Te jó ég!": "Вигук без дієслова, його не розбирають по словах: дослівно «ти, добре небо».",
  "A földút sáros eső után.": "Дієслова нема: «є» (van) перед прикметником для «він, вона, воно, вони» не кажуть. Спершу про що мова — a földút, потім яка вона — sáros, у кінці коли — eső után: után («після») стоїть після іменника.",
  "A műholdképen látni a kiszáradt patakmedret.": "Дієслово — látni («бачити») в інфінітиві: так, без особи, кажуть «видно». Спершу де — a műholdképen, потім látni, далі що — a kiszáradt patakmedret (-t).",
  "A porral oltó A, B és C tűzosztályra alkalmas.": "Дієслова нема: «є» (van) перед прикметником для «він, вона, воно, вони» не кажуть. Спершу про що мова — a porral oltó, потім що про нього сказано: для чого (A, B és C tűzosztályra) і в кінці який — alkalmas.",
  "A szén-dioxiddal oltó elektromos berendezésekhez jó.": "Дієслова нема: «є» (van) перед прикметником для «він, вона, воно, вони» не кажуть. Спершу про що мова — a szén-dioxiddal oltó, потім для чого (elektromos berendezésekhez) і в кінці який — jó.",
  "Az anyag: bronz, ezüst vagy vas.": "Коротка фраза без дієслова: спершу про що мова — az anyag, після двокрапки — перелік, перед останнім словом vagy («або»).",
  "Az állapot: ép, töredékes vagy sérült.": "Коротка фраза без дієслова: спершу про що мова — az állapot, після двокрапки — перелік, перед останнім словом vagy («або»).",
  "Fizetendő összeg: ötezer forint.": "Коротка фраза без дієслова: спершу про що мова — fizetendő összeg, після двокрапки — скільки. Fizetendő — «який треба сплатити» (-andó/-endő).",
  "Elméletileg igen, gyakorlatilag nem.": "Коротка фраза без дієслова: дві однакові частини через кому — спершу в якому сенсі (elméletileg, gyakorlatilag), потім відповідь (igen, nem).",
  "Egyrészt igaz, másrészt nem.": "Дієслова нема: «є» (van) перед прикметником не кажуть. Дві однакові частини через кому: egyrészt … másrészt — «з одного боку … з другого боку».",
};

function noVerbNote(parts: Tok[][], end: string): string {
  const ts = parts.flat();
  if (!ts.length) return "Коротка фраза без дієслова.";
  // A letter's closing: formula, colon, then the family name before the given name.
  const closing = CLOSINGS[ts[0].low];
  if (closing && ts[0].pause && ts.length === 3) return `Кінець листа: ${ts[0].w} («${closing}»), двокрапка й імʼя. Прізвище (${ts[1].w}) — перед іменем (${ts[2].w}): в угорській так завжди.`;

  const first = parts[0];
  const later = parts.slice(1).find((c) => c[0].low in CONJ_UA);
  const extra = later
    ? later[0].low === "mint"
      ? ` Після коми — mint («ніж») і з чим порівнюють: ${words(later.slice(1))}.`
      : ` Після коми — ${later[0].low} («${CONJ_UA[later[0].low]}») і друга частина, теж без дієслова.`
    : parts.length > 1
      ? " Після коми — ще одна частина, теж без дієслова."
      : "";
  const negIdx = first.findIndex((t) => t.low === "nem");
  const negNote = negIdx >= 0 && first[negIdx + 1] ? ` Nem — перед тим, що заперечує (${words(first.slice(negIdx + 1, negIdx + (ARTICLES.has(first[negIdx + 1].low) ? 4 : 2)))}).` : "";
  const participle = first.find((t) => PARTICIPLE.test(t.low) || t.low === "való");
  const partText = participle
    ? participle.low === "való"
      ? " Való — «призначений для; родом з»: це не дієслово."
      : ` ${upper(participle.low)} — прикметник від дієслова: ${/(ható|hető)$/.test(participle.low) ? "-ható/-hető «який можна …»" : "-andó/-endő «який треба …»"}.`
    : "";

  // Question word first: Hol a kulcs? Mi a neve?
  const q = QUESTION.has(first[0].low) ? first[0] : null;
  if (q && end === "?") {
    // Hány emeletes a ház?: the question word takes along what it asks about.
    const art = first.findIndex((t, k) => k > 0 && (DEF_ART.has(t.low) || DEMONSTRATIVE.has(t.low)));
    if (art > 1 && /^(milyen|melyik|mennyi|mekkora|hány.*)$/.test(q.low)) return `Питальне слово з тим, до чого воно належить, — ${words(first.slice(0, art))} — першим, далі про що питають — ${words(first.slice(art))}. ${COPULA}${extra}`;
    return `Питальне слово ${q.low} — першим, далі про що питають — ${words(first.slice(1))}. ${COPULA}${extra}`;
  }

  // Joined by és or vagy: Rend és tisztaság! Kártyával vagy készpénzzel?
  const orAt = first.findIndex((t) => t.low === "vagy");
  if (orAt > 0 && parts.length === 1) return `Коротка фраза без дієслова: два варіанти через vagy («чи») — ${words(first.slice(0, orAt))} і ${words(first.slice(orAt + 1))}.`;
  if (first.length === 3 && first[1].low === "és" && parts.length === 1) return "Коротка фраза без дієслова: два слова через és («і»).";

  // A wish or a request with the verb left out: Boldog új évet! Elnézést a késésért.
  const acc = first.find((t) => accusative(t.low) && !caseMarked(t.low) && !adjEnding(t.low));
  if (acc) return `Дієслово мають на увазі (бажаю, прошу, кинь…), але не кажуть, тому ${acc.low} — у знахідному відмінку (-t): це обʼєкт того дієслова.${extra}`;

  const h = halves(first);
  if (h) {
    const leadText = h.lead.length ? `${words(h.lead)} — на початку, далі ` : "Спершу ";
    const order = h.saidFirst
      ? `${leadText}головне — ${words(h.said)}, потім про що мова — ${words(h.subject)}.`
      : h.subject.length
        ? `${leadText}про що мова — ${words(h.subject)}, потім що про це сказано — ${words(h.said)}.`
        : `${h.lead.length ? `${words(h.lead)} — на початку. ` : ""}Про що мова, зрозуміло з розмови, тому сказано лише головне.`;
    return `${COPULA} ${order}${partText}${negNote}${extra}`;
  }
  const post = postNote(first);
  if (post) return `Коротка фраза без дієслова. ${post}${extra}`;
  // Határozatlan idejű szerződés. A következő héten.
  const np = DEF_ART.has(first[0].low) ? first.slice(1) : first;
  if (np.length >= 2 && parts.length === 1) return `Коротка фраза без дієслова: означення (${words(np.slice(0, -1))}) — перед іменником (${np[np.length - 1].w}), як в українській.${partText}`;
  return `Коротка фраза без дієслова.${partText}${extra}`;
}

const upper = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

const cache = new Map<string, string>();
/** The note for a sentence without a curated one. */
export function orderNote(hu: string): string {
  let n = cache.get(hu);
  if (n === undefined) {
    n = SPECIAL_NOTES[hu] ?? analyseOrder(hu).note;
    cache.set(hu, n);
  }
  return n;
}
