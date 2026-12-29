"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SessionDone } from "@/components/SessionDone";
import { RevealOptions } from "@/components/RevealOptions";
import { ResumeOffer } from "@/components/ResumeOffer";
import { clearSeries, isScore, restoreSeries, useRememberSeries, useResumeOffer, type SavedSeries } from "@/lib/resume";
import { HELD_BACK_TEXT, heldBack } from "@/lib/readiness";
import { mistakeCards, mistakeModeRequested, takeMistakeMode } from "@/lib/mistakes";
import { conjTaskById, randomPerson, type ConjTask } from "@/lib/conjcards";
import { pickCloze, type Cloze } from "@/lib/conjcloze";
import { ConjModes } from "@/components/ConjModes";
import { RareMark } from "@/components/RareMark";
import { conjugate, frameUa, isRare, isTransitive, paradigmOf, PRONOUN, slotsFor, tenseLabel } from "@/lib/conj";
import { compare, type Verdict } from "@/lib/dictation";
import { explainConj, slotOfForm } from "@/lib/conjexplain";
import { answer, Rating, sessionCards, type Grade } from "@/lib/scheduler";
import { queueWrite } from "@/lib/writes";
import { getTypingMode, shouldType, type TypingMode } from "@/lib/settings";
import { db, type CardRow } from "@/lib/db";
import { seedCards } from "@/lib/seed";
import { speak } from "@/lib/tts";
import { HuInput } from "@/components/HuInput";

/** Easy when answered this fast, counted from the card showing (think, open the options, pick). */
const FAST_MS = 8000;
const FAST_TYPED_MS = 10000;

type Outcome = Verdict | "revealed";
const VERDICT_TEXT: Record<Outcome, string> = {
  exact: "Правильно!",
  accents: "Майже — перевір довгі голосні.",
  wrong: "Не так.",
  revealed: "Правильна відповідь:",
};

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Conjugation drill. Card = verb × tense × definiteness; each time a random
 * person is asked: "(ő) ___ azt." → olvassa. Buttons (the right form among
 * other forms of the same verb) or typing, per the typing setting. After
 * the answer the whole six-form table is shown.
 */
export default function ConjPage() {
  const [queue, setQueue] = useState<CardRow[] | null>(null);
  const [held, setHeld] = useState(false);
  const [mode, setMode] = useState<TypingMode>("auto");
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // "Чому так?" — the explanation is hidden until asked for.
  const [why, setWhy] = useState(false);
  // The options stay hidden until asked for: recall the form first, then check it among the options.
  const [optionsShown, setOptionsShown] = useState(false);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [mistakes, setMistakes] = useState(false);
  const shownAt = useRef(Date.now());

  // A fresh series, or the saved unfinished one (lib/resume.ts).
  const start = useCallback(async (saved: SavedSeries | null) => {
    await seedCards();
    setMode(await getTypingMode());
    const back = saved ? await restoreSeries(saved, (keys) => db.cards.bulkGet(keys), (c: CardRow) => !!conjTaskById(c.itemId)) : null;
    const mm = back ? !!saved?.mistakes : takeMistakeMode("conj");
    setMistakes(mm);
    const q = back ? back.rows : shuffle((await (mm ? mistakeCards("conj") : sessionCards("conj", 20, 8))).filter((c) => conjTaskById(c.itemId)));
    setHeld(!back && !q.length && !mm ? await heldBack("conj") : false);
    setQueue(q);
    setI(back ? back.index : 0);
    setScore(back && isScore(saved?.score) ? saved.score : { right: 0, total: 0 });
    setPicked(null);
    setOutcome(null);
    shownAt.current = Date.now();
  }, []);
  const load = useCallback(() => start(null), [start]);

  const [offer, setOffer] = useResumeOffer("conj", () => mistakeModeRequested("conj"), load);
  useRememberSeries("conj", queue, i, picked !== null || outcome !== null, score, mistakes);

  const row = queue?.[i];
  const task: ConjTask | undefined = row ? conjTaskById(row.itemId) : undefined;
  const cardKey = row ? `${i}:${row.key}` : "";

  // The person and the button options are fixed per card showing.
  const deal = useMemo(() => {
    if (!task) return null;
    // A real sentence from the content when one uses this verb in this tense; its person is fixed.
    const cloze: Cloze | null = pickCloze(task);
    const person = cloze?.person ?? randomPerson(task.item, task.tense, task.def);
    const correct = conjugate(task.item, { tense: task.tense, def: task.def, person });
    const pool = slotsFor(task.item)
      .filter((s) => !isRare(task.item, s))
      .map((s) => ({ s, f: conjugate(task.item, s) }))
      .filter((x) => x.f && x.f !== correct)
      .sort((a, b) => Number(b.s.tense === task.tense) - Number(a.s.tense === task.tense) || Math.random() - 0.5);
    const others = [...new Set(pool.map((x) => x.f))].slice(0, 3);
    return { person, correct, cloze, options: shuffle([correct, ...others]) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cardKey identifies the showing
  }, [cardKey]);

  useEffect(() => {
    setPicked(null);
    setTyped("");
    setOutcome(null);
    setWhy(false);
    setOptionsShown(false);
    shownAt.current = Date.now();
  }, [cardKey]);

  if (offer) {
    return (
      <>
        <ConjModes at="conj" />
        <ResumeOffer
          title="Дієвідміна"
          saved={offer}
          onContinue={() => {
            setOffer(null);
            start(offer);
          }}
          onRestart={() => {
            clearSeries("conj");
            setOffer(null);
            load();
          }}
        />
      </>
    );
  }
  if (queue === null) return <p className="muted">Завантажую…</p>;

  if (!row || !task || !deal) {
    return (
      <>
        <ConjModes at="conj" />
        <SessionDone title="Дієвідміна" score={score} onAgain={load} step="conj" mistakes={mistakes} heldBack={held ? HELD_BACK_TEXT.conj : undefined} />
      </>
    );
  }

  const { item, tense, def } = task;
  const { person, correct, options, cloze } = deal;
  const typing = shouldType(mode, row);
  const done = typing ? outcome !== null : picked !== null;
  const ok = typing ? outcome === "exact" : picked === correct;
  const color = !done ? undefined : ok ? "var(--ok)" : outcome === "accents" ? "var(--warn)" : "var(--bad)";
  const tr = isTransitive(item);
  const object = def ? "azt" : tr ? "valamit" : "";
  const imp = tense === "imp";
  const mark = imp ? "!" : ".";
  // A sentence whose form is the same in both conjugations (eszem, olvastam) must not claim one of them.
  const defLabel = cloze?.shared ? "форма однакова в означеній і неозначеній відміні" : def ? "означена відміна" : "неозначена відміна";
  // Why this conjugation, in terms of the synthetic frame's own object. A real sentence
  // is explained after the answer («Чому так?»): its object can be implied (Nem tudom)
  // or be "me" (Meggyőztél — indefinite), which one line cannot cover.
  const reason = cloze
    ? null
    : def
      ? "означена, бо azt — конкретний обʼєкт"
      : tr
        ? "неозначена, бо valamit — неконкретний обʼєкт"
        : "неозначена: у цього дієслова немає обʼєкта";

  const grade = async (rating: Grade, right: boolean) => {
    const took = Date.now() - shownAt.current;
    setScore((s) => ({ right: s.right + (right ? 1 : 0), total: s.total + 1 }));
    queueWrite(() => answer(row, rating, took));
    if (right) speak(correct);
  };

  const pick = async (v: string) => {
    if (done) return;
    setPicked(v);
    const took = Date.now() - shownAt.current;
    const right = v === correct;
    await grade(right ? (took < FAST_MS ? Rating.Easy : Rating.Good) : Rating.Again, right);
  };

  const finish = async (o: Outcome) => {
    if (done) return;
    setOutcome(o);
    const took = Date.now() - shownAt.current;
    await grade(o === "exact" ? (took < FAST_TYPED_MS ? Rating.Easy : Rating.Good) : o === "accents" ? Rating.Hard : Rating.Again, o === "exact");
  };

  const check = () => {
    if (!typed.trim()) return;
    finish(compare(typed, correct));
  };

  const next = () => {
    setPicked(null);
    setOutcome(null);
    setI((n) => n + 1);
  };

  const table = paradigmOf(item, tense, def);
  // After the answer: the right form is green in the table; a wrong one is red —
  // in its row when it belongs to this table, otherwise named under it (whose form it is).
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const wrong = !done || ok ? null : typing ? (outcome === "wrong" && typed.trim() ? typed.trim() : null) : picked;
  const wrongInTable = !!wrong && table.some((r) => same(r.form, wrong));
  const wrongSlot = wrong && !wrongInTable ? slotOfForm(item, wrong, { tense, def, person }) : undefined;
  const explanation = why ? explainConj(item, { tense, def, person }, { correct, wrong, synthetic: !cloze }) : null;
  const slotText = (sl: { tense: typeof tense; def: boolean; person: typeof person }) =>
    `«${PRONOUN[sl.person]}» · ${tenseLabel(sl.tense)}${tr ? ` · ${sl.def ? "означена" : "неозначена"} відміна` : ""}`;

  return (
    <>
      <ConjModes at="conj" />
      <div className="row">
        <span className="muted">Дієвідміна · яка форма дієслова?</span>
        <span className="grow" />
        <span className="muted count">
          {i + 1} / {queue.length}
        </span>
      </div>
      <div className="progress">
        <div style={{ width: `${(i / queue.length) * 100}%` }} />
      </div>


      <div className="card big">
        <p className="muted" style={{ margin: 0 }}>{tenseLabel(tense)} · {defLabel}</p>
        {cloze ? (
          <>
            <p className="hu" lang="hu" style={{ fontSize: 24 }}>
              {cloze.hu} <span className="muted" style={{ fontSize: 18 }}>({PRONOUN[person]})</span>
            </p>
            <p className="ua" style={{ marginTop: 0 }}>{cloze.ua}</p>
          </>
        ) : (
          <>
            <p className="hu" lang="hu" style={{ fontSize: 26 }}>
              ({PRONOUN[person]}) <b>___</b>
              {object && ` ${object}`}{mark}
            </p>
            <p className="ua" style={{ marginTop: 0 }}>{frameUa(person, tense, object, !!item.conj?.persons)}</p>
          </>
        )}
        <p className="ua" style={{ fontSize: 16 }}>
          <b lang="hu">{item.hu}</b> — {item.ua}
        </p>
        {reason && <p className="muted" style={{ fontSize: 14, margin: "0 0 4px" }}>{reason}</p>}
        {done && (
          <>
            {typing && outcome && <p className="muted" style={{ margin: "0 0 4px", color }}>{VERDICT_TEXT[outcome]}</p>}
            <p className="example" lang="hu" style={{ color: "var(--ok)", fontSize: 24 }}>
              {cloze ? cloze.full : `(${PRONOUN[person]}) ${correct}${object ? ` ${object}` : ""}${mark}`}
            </p>
            {typing && outcome === "wrong" && typed.trim() && (
              <p className="muted" style={{ fontSize: 15, margin: 0 }}>
                ти написав: <s>{typed}</s>
              </p>
            )}
            <table className="conj-table" lang="hu">
              {tr && <caption>{def ? "означена відміна" : "неозначена відміна"}</caption>}
              <tbody>
                {table.map((r) => (
                  <tr key={r.person} className={r.person === person ? "ok" : wrong && same(r.form, wrong) ? "bad" : ""}>
                    <td className="muted">{PRONOUN[r.person]}</td>
                    <td>{r.form}{isRare(item, { tense, def, person: r.person }) && <RareMark />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {wrongSlot && (
              <p style={{ color: "var(--bad)", fontSize: 15, margin: "8px 0 0" }}>
                <b lang="hu">{wrong}</b> — це форма {slotText(wrongSlot)}
              </p>
            )}
            <button type="button" className="btn ghost" onClick={() => setWhy((v) => !v)} style={{ marginTop: 12, minHeight: 0, padding: "6px 12px", fontSize: 14 }}>
              {why ? "Сховати пояснення" : "Чому так?"}
            </button>
            {explanation && (
              <div className="why">
                <p className="why-h">
                  Чому <span lang="hu">{correct}</span>
                </p>
                <ul>
                  {explanation.why.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
                {explanation.whyNot.length > 0 && (
                  <>
                    <p className="why-h">
                      Чому не <span lang="hu">{wrong}</span>
                    </p>
                    <ul>
                      {explanation.whyNot.map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {typing ? (
        <>
          <HuInput
            id="conj-input"
            value={typed}
            onChange={setTyped}
            onEnter={() => (done ? next() : check())}
            disabled={done}
            done={done}
            focusKey={cardKey}
            placeholder="форма дієслова…"
          />
          {done ? (
            <button className="btn primary" onClick={next}>
              Далі
            </button>
          ) : (
            <div className="row">
              <button className="btn ghost" onClick={() => finish("revealed")}>
                Показати
              </button>
              <button className="btn primary" onClick={check} disabled={!typed.trim()}>
                Перевірити
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          {picked && (
            <button className="btn primary" onClick={next} style={{ marginBottom: 12 }} ref={(el) => el?.scrollIntoView({ block: "nearest" })}>
              Далі
            </button>
          )}
          <RevealOptions shown={optionsShown || !!picked} onShow={() => setOptionsShown(true)} hint="Спершу згадай форму сам, потім відкрий варіанти.">
            <div className="choices" style={{ gridTemplateColumns: "1fr 1fr" }}>
              {options.map((v) => {
                let cls = "btn";
                if (picked) {
                  if (v === correct) cls += " right";
                  else if (v === picked) cls += " wrong";
                }
                return (
                  <button key={v} className={cls} lang="hu" onClick={() => pick(v)} disabled={!!picked}>
                    {v}
                  </button>
                );
              })}
            </div>
          </RevealOptions>
        </>
      )}
    </>
  );
}
