"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHome } from "@/components/BackHome";
import { SessionDone } from "@/components/SessionDone";
import { RevealOptions } from "@/components/RevealOptions";
import { ResumeOffer } from "@/components/ResumeOffer";
import { clearSeries, isScore, restoreSeries, useRememberSeries, useResumeOffer, type SavedSeries } from "@/lib/resume";
import { HELD_BACK_TEXT, heldBack } from "@/lib/readiness";
import { dealFor, dialogueTaskById, type DialogueTask } from "@/lib/dialogues";
import { mistakeCards, mistakeModeRequested, takeMistakeMode } from "@/lib/mistakes";
import { answer, Rating, sessionCards, type Grade } from "@/lib/scheduler";
import { queueWrite } from "@/lib/writes";
import { db, type CardRow } from "@/lib/db";
import { seedCards } from "@/lib/seed";

const FAST_MS = 25000;

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Dialogue comprehension: read the exchange, then either answer a question
 * about it (Ukrainian) or pick the missing line. After the answer every line
 * gets its translation. Right → Good (fast → Easy), wrong → Again.
 */
export default function DialoguesPage() {
  const [queue, setQueue] = useState<CardRow[] | null>(null);
  const [held, setHeld] = useState(false);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [showUa, setShowUa] = useState(false);
  // Options hidden until asked for: answer in your head first.
  const [optionsShown, setOptionsShown] = useState(false);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [mistakeMode, setMistakeMode] = useState(false);
  const shownAt = useRef(Date.now());

  // A fresh series, or the saved unfinished one (lib/resume.ts).
  const start = useCallback(async (saved: SavedSeries | null) => {
    await seedCards();
    const back = saved ? await restoreSeries(saved, (keys) => db.cards.bulkGet(keys), (c: CardRow) => !!dialogueTaskById(c.itemId)) : null;
    const mm = back ? !!saved?.mistakes : takeMistakeMode("dialogue");
    setMistakeMode(mm);
    const q = back ? back.rows : shuffle((await (mm ? mistakeCards("dialogue") : sessionCards("dialogue", 10, 4, 4))).filter((c) => dialogueTaskById(c.itemId)));
    setHeld(!back && !q.length && !mm ? await heldBack("dialogue") : false);
    setQueue(q);
    setI(back ? back.index : 0);
    setScore(back && isScore(saved?.score) ? saved.score : { right: 0, total: 0 });
    setPicked(null);
    setShowUa(false);
    shownAt.current = Date.now();
  }, []);
  const load = useCallback(() => start(null), [start]);

  const [offer, setOffer] = useResumeOffer("dialogue", () => mistakeModeRequested("dialogue"), load);
  useRememberSeries("dialogue", queue, i, picked !== null, score, mistakeMode);

  const row = queue?.[i];
  const task: DialogueTask | undefined = row ? dialogueTaskById(row.itemId) : undefined;
  const cardKey = row ? `${i}:${row.key}` : "";
  const first = row?.reps === 0;
  const deal = useMemo(() => (task ? dealFor(task, first) : null), [task, first]);

  useEffect(() => {
    setPicked(null);
    setShowUa(false);
    setOptionsShown(false);
    shownAt.current = Date.now();
  }, [cardKey]);

  if (offer) {
    return (
      <ResumeOffer
        back={{ href: "/", label: "На головну" }}
        title="Діалоги"
        saved={offer}
        onContinue={() => {
          setOffer(null);
          start(offer);
        }}
        onRestart={() => {
          clearSeries("dialogue");
          setOffer(null);
          load();
        }}
      />
    );
  }
  if (queue === null) return <p className="muted">Завантажую…</p>;
  if (!row || !task || !deal) return <SessionDone title="Діалоги" score={score} onAgain={load} step="dialogue" mistakes={mistakeMode} heldBack={held ? HELD_BACK_TEXT.dialogue : undefined} />;

  const d = task.dialogue;
  const done = picked !== null;
  const right = picked === deal.answer;

  const pick = (v: string) => {
    if (done) return;
    setPicked(v);
    setShowUa(true);
    const took = Date.now() - shownAt.current;
    const ok = v === deal.answer;
    const rating: Grade = ok ? (took < FAST_MS ? Rating.Easy : Rating.Good) : Rating.Again;
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
    queueWrite(() => answer(row, rating, took));
  };

  return (
    <>
      <BackHome />
      <div className="row">
        <span className="muted">Діалоги · {deal.kind === "question" ? "прочитай і дай відповідь" : "яка репліка пропущена?"}</span>
        <span className="grow" />
        <span className="muted count">
          {i + 1} / {queue.length}
        </span>
      </div>
      <div className="progress">
        <div style={{ width: `${(i / queue.length) * 100}%` }} />
      </div>

      <div className="card" style={{ padding: "14px 14px 10px" }}>
        <p className="muted" style={{ margin: "0 0 10px", fontSize: 14 }}>{d.title}</p>
        <div className="chat" lang="hu">
          {d.lines.map((l, n) => {
            const hidden = deal.kind === "gap" && deal.line === n && !done;
            const isGap = deal.kind === "gap" && deal.line === n;
            return (
              <div key={n} className={`bubble ${l.who === d.lines[0].who ? "a" : "b"}${isGap ? " gap" : ""}`} style={isGap && done ? { borderColor: right ? "var(--ok)" : "var(--bad)" } : undefined}>
                <span className="who">{l.who}</span>
                <span>{hidden ? "…" : l.hu}</span>
                {showUa && !hidden && <span className="ua-line" lang="uk">{l.ua}</span>}
              </div>
            );
          })}
        </div>
        {!done && (
          <button className="btn ghost" onClick={() => setShowUa((v) => !v)} style={{ marginTop: 8, minHeight: 0, padding: "6px 12px", fontSize: 14 }}>
            {showUa ? "Сховати переклад" : "Показати переклад"}
          </button>
        )}
      </div>

      <p style={{ margin: "14px 0 8px", fontSize: 18 }}>
        <b>{deal.prompt}</b>
      </p>
      <RevealOptions shown={optionsShown || done} onShow={() => setOptionsShown(true)}>
        <div className="choices" style={{ gridTemplateColumns: "1fr" }}>
          {deal.options.map((v) => {
            let cls = "btn";
            if (done) {
              if (v === deal.answer) cls += " right";
              else if (v === picked) cls += " wrong";
            }
            return (
              <button key={v} className={cls} lang={deal.kind === "gap" ? "hu" : undefined} onClick={() => pick(v)} disabled={done} style={{ textAlign: "left", minHeight: 48 }}>
                {v}
              </button>
            );
          })}
        </div>
      </RevealOptions>
      {done && (
        <button className="btn primary" onClick={() => setI((n) => n + 1)} style={{ marginTop: 12 }} ref={(el) => el?.scrollIntoView({ block: "nearest" })}>
          Далі
        </button>
      )}
    </>
  );
}
