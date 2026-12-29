"use client";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConjModes } from "@/components/ConjModes";
import { Hu } from "@/components/GuideUI";
import { ResumeOffer } from "@/components/ResumeOffer";
import { RevealOptions } from "@/components/RevealOptions";
import { SessionDone } from "@/components/SessionDone";
import { conjugate, frameUa, isTransitive, PRONOUN } from "@/lib/conj";
import { explainConj } from "@/lib/conjexplain";
import { answerKey, answerLabel, answersOf, dealSeries, defsLabel, optionsFor, questionByKey, recordKinds, signOf, takeVerbTest, timeLabel, verbSeries, whyWrong, type FormAnswer, type FormQuestion } from "@/lib/formquiz";
import { goTo, IRREGULAR_VERBS, verbItem } from "@/lib/guide";
import { clearSeries, isScore, restoreSeries, useRememberSeries, useResumeOffer, type SavedSeries } from "@/lib/resume";
import { queueWrite } from "@/lib/writes";

const HELD = "Тут трапляються дієслова, які ти вже бачив у «Картках». Повтори ще кілька — і вправа відкриється.";

/**
 * The form is given; name its tense or mood and its conjugation
 * (lib/formquiz.ts). A mixed series, or the test of one verb when opened from
 * its tables in the guide.
 */
export default function FormsPage() {
  const [queue, setQueue] = useState<FormQuestion[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<FormAnswer | null>(null);
  const [shown, setShown] = useState(false);
  const [why, setWhy] = useState(false);
  const [score, setScore] = useState({ right: 0, total: 0 });

  // The verb under test (null: a mixed series); undefined until the request is read.
  const [verb, setVerb] = useState<string | null | undefined>(undefined);
  const asked = useRef<string | null | undefined>(undefined);
  const router = useRouter();
  useEffect(() => {
    if (asked.current === undefined) asked.current = takeVerbTest();
    setVerb(asked.current);
  }, []);
  // Each verb keeps its own unfinished test: with 60-odd forms it is often left halfway.
  const page = verb === undefined ? null : verb ? `forms:${verb}` : "forms";

  const start = useCallback(
    async (saved: SavedSeries | null) => {
      const back = saved ? await restoreSeries(saved, async (keys) => keys.map(questionByKey), () => true) : null;
      setQueue(back ? back.rows : verb ? verbSeries(verbItem(verb)) : await dealSeries());
      setI(back ? back.index : 0);
      setScore(back && isScore(saved?.score) ? saved.score : { right: 0, total: 0 });
      setPicked(null);
    },
    [verb],
  );
  const load = useCallback(() => start(null), [start]);
  const [offer, setOffer] = useResumeOffer(page, () => false, load);
  useRememberSeries(page, queue, i, picked !== null, score, false);

  const q = queue?.[i];
  const cardKey = q ? `${i}:${q.key}` : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps -- cardKey identifies the showing
  const options = useMemo(() => (q ? optionsFor(q) : []), [cardKey]);
  useEffect(() => {
    setPicked(null);
    setShown(false);
    setWhy(false);
  }, [cardKey]);

  const top = verb ? (
    <button type="button" className="btn ghost verb-back" onClick={() => goTo(IRREGULAR_VERBS.includes(verb) ? { href: "/guide/verbs", view: "irregular", item: verb } : { href: "/guide/all-verbs", item: verb }, router.push)}>
      ← Усі форми <span lang="hu">{verb}</span>
    </button>
  ) : (
    <ConjModes at="forms" />
  );
  if (offer) {
    return (
      <>
        {top}
        <ResumeOffer
          title={verb ? `Тест: ${verb}` : "Впізнай форму"}
          saved={offer}
          onContinue={() => {
            setOffer(null);
            start(offer);
          }}
          onRestart={() => {
            if (page) clearSeries(page);
            setOffer(null);
            load();
          }}
        />
      </>
    );
  }
  if (queue === null) return <p className="muted">Завантажую…</p>;
  if (!q)
    return (
      <>
        {top}
        <SessionDone title={verb ? `Тест: ${verb}` : "Впізнай форму"} score={score} onAgain={load} heldBack={queue.length ? undefined : HELD} />
      </>
    );

  const { item, slot, form, readings } = q;
  const tr = isTransitive(item);
  const answers = answersOf(q);
  const right = new Set(answers.map(answerKey));
  const ok = picked !== null && right.has(answerKey(picked));
  const objectOf = (def: boolean) => (def ? "azt" : tr ? "valamit" : "");
  // The person is part of what the ending tells: shown only after the answer.
  const persons = [...new Set(readings.map((r) => PRONOUN[r.person]))].join(" / ");
  const wrong = picked && !ok ? whyWrong(q, picked) : null;

  const pick = (a: FormAnswer) => {
    if (picked) return;
    const good = right.has(answerKey(a));
    setPicked(a);
    setScore((s) => ({ right: s.right + (good ? 1 : 0), total: s.total + 1 }));
    queueWrite(() => recordKinds(readings, good));
    // In the test of one verb a missed form comes back once at the end.
    if (verb && !good && !queue.slice(0, i).some((x) => x.key === q.key)) setQueue([...queue, q]);
  };
  const next = () => {
    setPicked(null);
    setI((n) => n + 1);
  };

  return (
    <>
      {top}
      <div className="row">
        <span className="muted">{verb ? "Тест · що це за форма?" : "Дієвідміна · що це за форма?"}</span>
        <span className="grow" />
        <span className="muted count">
          {i + 1} / {queue.length}
        </span>
      </div>
      <div className="progress">
        <div style={{ width: `${(i / queue.length) * 100}%` }} />
      </div>

      <div className="card big" style={{ minHeight: 190 }}>
        <p className="hu" lang="hu">
          {form}
        </p>
        <p className="ua" style={{ fontSize: 16 }}>
          <b lang="hu">{item.hu}</b> — {item.ua}
        </p>
        {!tr && <p className="muted" style={{ fontSize: 14, margin: "4px 0 0" }}>обʼєкта в цього дієслова немає, тому відміна лише неозначена</p>}
        {picked && (
          <>
            <p style={{ color: "var(--ok)", fontSize: 18, fontWeight: 600, margin: "16px 0 4px" }}>{answerLabel(answers, tr)} · {persons}</p>
            {readings.map((r) => (
              <p key={`${r.tense}.${r.def}.${r.person}`} style={{ margin: "0 0 6px" }}>
                <span lang="hu">
                  <span className="muted">({PRONOUN[r.person]})</span> {form}
                  {objectOf(r.def) && ` ${objectOf(r.def)}`}
                  {r.tense === "imp" ? "!" : "."}
                </span>{" "}
                <span className="muted">— {frameUa(r.person, r.tense, objectOf(r.def) as "azt" | "valamit" | "", !!item.conj?.persons)}</span>
              </p>
            ))}
            <p style={{ fontSize: 15, margin: 0 }}>
              <Hu text={signOf(q)} />
            </p>
            {wrong && (
              <p style={{ color: "var(--bad)", fontSize: 15, margin: "8px 0 0" }}>
                {wrong.text}
                {wrong.forms.map((f, n) => (
                  <Fragment key={f.label}>
                    {wrong.forms.length > 1 ? <br /> : " "}
                    {f.label} <b lang="hu">{f.form}</b>
                    {n < wrong.forms.length - 1 && ","}
                  </Fragment>
                ))}
              </p>
            )}
            <button type="button" className="btn ghost" onClick={() => setWhy((v) => !v)} style={{ marginTop: 12, minHeight: 0, padding: "6px 12px", fontSize: 14 }}>
              {why ? "Сховати пояснення" : "Чому так?"}
            </button>
            {why && (
              <div className="why">
                <ul>
                  {explainConj(item, slot, { correct: form, synthetic: true }).why.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>

      {picked && (
        <button className="btn primary" onClick={next} style={{ marginBottom: 12 }} ref={(el) => el?.scrollIntoView({ block: "nearest" })}>
          Далі
        </button>
      )}
      <RevealOptions shown={shown || !!picked} onShow={() => setShown(true)} hint="Спершу назви особу, час або спосіб і відміну, потім відкрий варіанти.">
        <div className="choices" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {options.map((a) => {
            const key = answerKey(a);
            const cls = !picked ? "btn" : right.has(key) ? "btn right" : key === answerKey(picked) ? "btn wrong" : "btn";
            return (
              <button key={key} className={`${cls} kind`} onClick={() => pick(a)} disabled={!!picked}>
                {timeLabel(a.time)}
                {tr && <small>{defsLabel(a.defs)}</small>}
              </button>
            );
          })}
        </div>
      </RevealOptions>
    </>
  );
}
