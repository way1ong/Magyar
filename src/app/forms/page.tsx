"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConjModes } from "@/components/ConjModes";
import { Hu } from "@/components/GuideUI";
import { ResumeOffer } from "@/components/ResumeOffer";
import { RevealOptions } from "@/components/RevealOptions";
import { SessionDone } from "@/components/SessionDone";
import { conjugate, frameUa, isTransitive, PRONOUN } from "@/lib/conj";
import { explainConj } from "@/lib/conjexplain";
import { dealSeries, defLabel, kindKey, kindLabel, optionsFor, questionByKey, questionOfKind, recordKind, signOf, takeVerbTest, verbSeries, verbTestRequested, type FormKind, type FormQuestion } from "@/lib/formquiz";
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
  const [picked, setPicked] = useState<FormKind | null>(null);
  const [shown, setShown] = useState(false);
  const [why, setWhy] = useState(false);
  const [score, setScore] = useState({ right: 0, total: 0 });

  // The verb under test; asked for once, kept for «Ще раз».
  const [verb, setVerb] = useState<string | null>(null);
  const asked = useRef<string | null>(null);
  const router = useRouter();

  const start = useCallback(async (saved: SavedSeries | null) => {
    const back = saved ? await restoreSeries(saved, async (keys) => keys.map(questionByKey), () => true) : null;
    setQueue(back ? back.rows : await dealSeries());
    setI(back ? back.index : 0);
    setScore(back && isScore(saved?.score) ? saved.score : { right: 0, total: 0 });
    setPicked(null);
  }, []);
  const load = useCallback(() => {
    asked.current ??= takeVerbTest();
    const hu = asked.current;
    if (!hu) return start(null);
    setVerb(hu);
    setQueue(verbSeries(verbItem(hu)));
    setI(0);
    setScore({ right: 0, total: 0 });
    setPicked(null);
  }, [start]);
  const [offer, setOffer] = useResumeOffer("forms", verbTestRequested, load);
  useRememberSeries(verb ? null : "forms", queue, i, picked !== null, score, false);

  const q = queue?.[i];
  const cardKey = q ? `${i}:${q.key}` : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps -- cardKey identifies the showing
  const options = useMemo(() => (q ? optionsFor(q) : []), [cardKey]);
  useEffect(() => {
    setPicked(null);
    setShown(false);
    setWhy(false);
  }, [cardKey]);

  if (offer) {
    return (
      <ResumeOffer
        title="Впізнай форму"
        saved={offer}
        onContinue={() => {
          setOffer(null);
          start(offer);
        }}
        onRestart={() => {
          clearSeries("forms");
          setOffer(null);
          load();
        }}
      />
    );
  }
  if (queue === null) return <p className="muted">Завантажую…</p>;
  const back = verb && (
    <button type="button" className="btn ghost verb-back" onClick={() => goTo(IRREGULAR_VERBS.includes(verb) ? { href: "/guide/verbs", view: "irregular", item: verb } : { href: "/guide/all-verbs", item: verb }, router.push)}>
      ← Усі форми <span lang="hu">{verb}</span>
    </button>
  );
  if (!q)
    return (
      <>
        {back}
        <SessionDone title={verb ? `Тест: ${verb}` : "Впізнай форму"} score={score} onAgain={load} heldBack={queue.length ? undefined : HELD} />
      </>
    );

  const { item, slot, form } = q;
  const tr = isTransitive(item);
  const right = kindKey(slot);
  const ok = picked !== null && kindKey(picked) === right;
  const object = slot.def ? "azt" : tr ? "valamit" : "";
  const label = (k: FormKind) => `${kindLabel(k.tense)}${tr ? ` · ${defLabel(k.def)} відміна` : ""}`;

  const pick = (k: FormKind) => {
    if (picked) return;
    const good = kindKey(k) === right;
    setPicked(k);
    setScore((s) => ({ right: s.right + (good ? 1 : 0), total: s.total + 1 }));
    queueWrite(() => recordKind(slot, good));
    // In the test of one verb a missed kind comes back once at the end, with another person if it has one.
    const again = verb && !good && !queue.slice(0, i).some((x) => kindKey(x.slot) === right) ? questionOfKind(item, slot, q.key) : null;
    if (again) setQueue([...queue, again]);
  };
  const next = () => {
    setPicked(null);
    setI((n) => n + 1);
  };

  return (
    <>
      {back}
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
      {i === 0 && !picked && !verb && <ConjModes at="forms" />}

      <div className="card big">
        <p className="hu" lang="hu">
          <span className="muted" style={{ fontSize: 20, fontWeight: 400 }}>({PRONOUN[slot.person]})</span> {form}
        </p>
        <p className="ua" style={{ fontSize: 16 }}>
          <b lang="hu">{item.hu}</b> — {item.ua}
        </p>
        {!tr && <p className="muted" style={{ fontSize: 14, margin: "4px 0 0" }}>обʼєкта в цього дієслова немає, тому відміна лише неозначена</p>}
        {picked && (
          <>
            <p style={{ color: "var(--ok)", fontSize: 18, fontWeight: 600, margin: "16px 0 4px" }}>{label(slot)}</p>
            <p style={{ margin: "0 0 8px" }}>
              <span lang="hu">
                {form}
                {object && ` ${object}`}
                {slot.tense === "imp" ? "!" : "."}
              </span>{" "}
              <span className="muted">— {frameUa(slot.person, slot.tense, object, !!item.conj?.persons)}</span>
            </p>
            <p style={{ fontSize: 15, margin: 0 }}>
              <Hu text={signOf(q)} />
            </p>
            {!ok && (
              <p style={{ color: "var(--bad)", fontSize: 15, margin: "8px 0 0" }}>
                {label(picked)} — це <b lang="hu">{conjugate(item, { ...picked, person: slot.person })}</b>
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
      <RevealOptions shown={shown || !!picked} onShow={() => setShown(true)} hint="Спершу назви час або спосіб і відміну, потім відкрий варіанти.">
        <div className="choices" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {options.map((k) => {
            const key = kindKey(k);
            const cls = !picked ? "btn" : key === right ? "btn right" : key === kindKey(picked) ? "btn wrong" : "btn";
            return (
              <button key={key} className={`${cls} kind`} onClick={() => pick(k)} disabled={!!picked}>
                {kindLabel(k.tense)}
                {tr && <small>{defLabel(k.def)}</small>}
              </button>
            );
          })}
        </div>
      </RevealOptions>
    </>
  );
}
