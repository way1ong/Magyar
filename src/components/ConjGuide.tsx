"use client";
import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { conjugate, hasImperative, isRare, isTransitive, PERSONS, personsOf, presPastTwin, PRONOUN, tenseLabel, type Person, type Tense } from "@/lib/conj";
import { verbItem, type ConjCard } from "@/lib/guide";
import type { Item } from "@/lib/types";
import { requestVerbTest } from "@/lib/formquiz";
import { isMood, type Mood } from "@/lib/moodhints";
import { DataTable, Hu } from "./GuideUI";
import { MoodHint, MoodToggle } from "./MoodHint";
import { RareMark } from "./RareMark";
import { TwinNote, twinClass } from "./TwinNote";

/**
 * Conjugation reference for the guide, computed from lib/conj.ts so it can
 * never disagree with the exercises: the endings of each tense, the tense on
 * three verbs side by side, and every form of one verb as narrow tables that
 * fit a phone. The explanations themselves are cards in content/guide.json.
 */

const ENDINGS: Partial<Record<Tense, { rows: string[][]; note?: string }>> = {
  pres: {
    rows: [
      ["én", "-ok / -ek / -ök (-ik дієслова: -om / -em / -öm)", "-om / -em / -öm"],
      ["te", "-sz (після s, sz, z, dz: -ol / -el / -öl)", "-od / -ed / -öd"],
      ["ő", "без закінчення (-ik дієслова: -ik)", "-ja / -i"],
      ["mi", "-unk / -ünk", "-juk / -jük"],
      ["ti", "-tok / -tek / -tök", "-játok / -itek"],
      ["ők", "-nak / -nek", "-ják / -ik"],
    ],
    note: "Після двох приголосних і після -ít у te та ők вставляється голосна: mondasz, mondanak; tanítasz, tanítanak. У ti це залежить від кінця основи: értetek, hallotok, але mondtok, szerettek.",
  },
  past: {
    rows: [
      ["én", "-tam / -tem", "-tam / -tem"],
      ["te", "-tál / -tél", "-tad / -ted"],
      ["ő", "-t або -ott / -ett / -ött", "-ta / -te"],
      ["mi", "-tunk / -tünk", "-tuk / -tük"],
      ["ti", "-tatok / -tetek", "-tátok / -tétek"],
      ["ők", "-tak / -tek", "-ták / -ték"],
    ],
    note: "Чи стоїть голосна перед t, показують групи вище: értettem, mondtam, vártam.",
  },
  fut: {
    rows: [
      ["én", "fogok", "fogom"],
      ["te", "fogsz", "fogod"],
      ["ő", "fog", "fogja"],
      ["mi", "fogunk", "fogjuk"],
      ["ti", "fogtok", "fogjátok"],
      ["ők", "fognak", "fogják"],
    ],
    note: "Після fog — інфінітив: fogok dolgozni, fogom megnézni.",
  },
  imp: {
    rows: [
      ["én", "-jak / -jek", "-jam / -jem"],
      ["te", "-j (довше: -jál / -jél)", "-d (nézd, mondd); довше -jad / -jed"],
      ["ő", "-jon / -jen / -jön", "-ja / -je"],
      ["mi", "-junk / -jünk", "-juk / -jük"],
      ["ti", "-jatok / -jetek", "-játok / -jétek"],
      ["ők", "-janak / -jenek", "-ják / -jék"],
    ],
  },
  cond: {
    rows: [
      ["én", "-nék", "-nám / -ném"],
      ["te", "-nál / -nél", "-nád / -néd"],
      ["ő", "-na / -ne", "-ná / -né"],
      ["mi", "-nánk / -nénk", "-nánk / -nénk"],
      ["ti", "-nátok / -nétek", "-nátok / -nétek"],
      ["ők", "-nának / -nének", "-nák / -nék"],
    ],
  },
};

export function EndingsTable({ tense }: { tense: Tense }) {
  const e = ENDINGS[tense];
  if (!e) return null;
  return (
    <>
      <h3 className="guide-h3">{tense === "fut" ? "Форми fog" : "Закінчення"}</h3>
      <DataTable head={["особа", "неозначена", "означена"]} rows={e.rows} />
      {e.note && (
        <p className="guide-note">
          <Hu text={e.note} />
        </p>
      )}
    </>
  );
}

const SAMPLE = ["várni", "kérni", "köszönni"];

/** One tense on three verbs, one per vowel-harmony class, side by side. */
export function SampleForms({ tense }: { tense: Tense }) {
  if (tense === "fut") return null;
  const verbs = SAMPLE.map((hu) => verbItem(hu));
  const rows = (def: boolean) => PERSONS.map((p) => [PRONOUN[p], ...verbs.map((v) => conjugate(v, { tense, def, person: p }))]);
  return (
    <>
      <h3 className="guide-h3">На трьох дієсловах</h3>
      <p className="guide-note">
        <Hu text="várni — чекати (задні голосні), kérni — просити (передні), köszönni — дякувати, вітатися (передні огублені)." />
      </p>
      <p className="guide-sub">неозначена: нема обʼєкта або він неконкретний</p>
      <DataTable head={["особа", ...SAMPLE]} rows={rows(false)} hu={[1, 2, 3]} />
      <p className="guide-sub">означена: конкретний обʼєкт</p>
      <DataTable head={["особа", ...SAMPLE]} rows={rows(true)} hu={[1, 2, 3]} />
    </>
  );
}

export function ConjCardView({ card }: { card: ConjCard }) {
  return (
    <section id={`g-${card.id}`} className="guide-card">
      <h3>{card.title}</h3>
      <p className="guide-lead">
        <Hu text={card.lead} />
      </p>
      {card.points && (
        <ul className="guide-points">
          {card.points.map((p) => (
            <li key={p}>
              <Hu text={p} />
            </li>
          ))}
        </ul>
      )}
      {card.table && (card.table.rows.some((r) => r.some((c) => c.length > 24)) ? <Rules {...card.table} /> : <DataTable head={card.table.head} rows={card.table.rows} />)}
    </section>
  );
}

/** A table with long cells, as one block per row: it reads better on a phone than squeezed columns. */
function Rules({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="rules">
      {rows.map((r) => (
        <div key={r[0]} className="rule">
          <p className="rule-h">
            <small>{head[0]}</small> <Hu text={r[0]} />
          </p>
          {r.slice(1, -1).map((c) => (
            <p key={c}>
              <Hu text={c} />
            </p>
          ))}
          {r.length > 1 && (
            <p className="rule-ex">
              <Hu text={r[r.length - 1]} />
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

const BLOCKS: Tense[] = ["pres", "past", "fut", "pot", "imp", "cond"];

/** Every form of one verb: the key forms first, then one narrow table per tense. */
export function VerbForms({ item, tip }: { item: Item; tip?: string }) {
  const [hint, setHint] = useState<Mood | null>(null);
  const router = useRouter();
  const tr = isTransitive(item);
  const imp = hasImperative(item);
  const f = (tense: Tense, def: boolean, person: Person) => conjugate(item, { tense, def, person });
  const persons = personsOf(item);
  // A verb used only of things and events (történik) shows its 3rd person instead of «я», «ти».
  const all = persons.length === 6;
  const me: Person = all ? "1sg" : "3sg";
  const presWho: Person = isRare(item, { tense: "pres", def: false, person: me }) ? "3sg" : me;
  const fut = f("fut", false, me);
  const futIsFog = fut.includes(" ");
  const twin = presPastTwin(item);
  const key: [string, string, string][] = [
    ["теперішній", f("pres", false, presWho), !all ? "воно" : presWho === "1sg" ? "я" : "він, вона"],
    ["минулий", f("past", false, "3sg"), all ? "він, вона" : "воно"],
    ["майбутній", fut, all ? "я" : "воно"],
    ...(imp ? ([["наказовий", f("imp", false, all ? "2sg" : "3sg") + "!", all ? "ти" : "хай"]] as [string, string, string][]) : []),
    ["умовний", f("cond", false, me), all ? "я б" : "воно б"],
    ["може", f("pot", false, "3sg"), all ? "він, вона" : "воно"],
  ];
  const fogLine = (def: boolean) => persons.slice(0, 3).map((p) => f("fut", def, p)).join(", ") + (all ? "…" : "");
  return (
    <div className="verb-forms">
      <h3 className="verb-title">
        <span lang="hu">{item.hu}</span> {item.ua && <span className="muted">— {item.ua}</span>}
      </h3>
      {tip && (
        <p className="guide-note">
          <Hu text={tip} />
        </p>
      )}
      <dl className="key-forms">
        {key.map(([label, form, who]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <b lang="hu">{form}</b> <small>{who}</small>
            </dd>
          </div>
        ))}
      </dl>
      {!all && <p className="guide-sub">{persons.length === 1 ? "Лише форма «ő»: так кажуть про погоду." : "Лише форми «ő» і «ők»: так кажуть про речі й події."}</p>}
      {!tr && <p className="guide-sub">Лише неозначена відміна: обʼєкта в цього дієслова нема.</p>}
      <div className={tr ? "tense-grid" : "tense-grid two"}>
        {BLOCKS.filter((t) => (t !== "imp" || imp) && (t !== "fut" || !futIsFog)).map((t) => (
          <Fragment key={t}>
            <div>
              <h4 className="guide-sub">{isMood(t) ? <MoodToggle label={tenseLabel(t)} open={hint === t} onClick={() => setHint(hint === t ? null : t)} /> : tenseLabel(t)}</h4>
              <table className="guide-table forms">
                {tr && (
                  <thead>
                    <tr>
                      <th />
                      <th>неозначена</th>
                      <th>означена</th>
                    </tr>
                  </thead>
                )}
                <tbody>
                  {persons.map((p) => (
                    <tr key={p}>
                      <td>{PRONOUN[p]}</td>
                      <td lang="hu" className={twinClass(twin, t, false, p)}>
                        {f(t, false, p)}
                        {isRare(item, { tense: t, def: false, person: p }) && <RareMark />}
                      </td>
                      {tr && <td lang="hu">{f(t, true, p)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {isMood(t) && hint === t && (
              <div className="span-all">
                <MoodHint item={item} mood={t} />
              </div>
            )}
            {/* Right under the present and past tables, which show the twin. */}
            {t === "past" && twin && (
              <div className="span-all">
                <TwinNote form={twin} />
              </div>
            )}
          </Fragment>
        ))}
      </div>
      {futIsFog && (
        <p className="guide-note">
          <b>Майбутній час</b> — fog + інфінітив: <span lang="hu">{fogLine(false)}</span>
          {tr && (
            <>
              ; з конкретним обʼєктом: <span lang="hu">{fogLine(true)}</span>
            </>
          )}
        </p>
      )}
      <button
        type="button"
        className="btn"
        style={{ marginTop: 10 }}
        onClick={() => {
          requestVerbTest(item.hu);
          router.push("/forms");
        }}
      >
        🔍 Перевір себе: форми <span lang="hu">{item.hu}</span>
      </button>
    </div>
  );
}
