"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { itemById } from "@/lib/content";
import { answer, previewIntervals, Rating, sessionCards, type Grade } from "@/lib/scheduler";
import { queueWrite } from "@/lib/writes";
import { SessionDone } from "@/components/SessionDone";
import { AltLine, CtxLine } from "@/components/CtxLine";
import { ResumeOffer } from "@/components/ResumeOffer";
import { clearSeries, isScore, restoreSeries, useRememberSeries, useResumeOffer, type SavedSeries } from "@/lib/resume";
import { mistakeCards, mistakeModeRequested, takeMistakeMode } from "@/lib/mistakes";
import { db, type CardRow } from "@/lib/db";
import { seedCards } from "@/lib/seed";
import { speakItem } from "@/lib/tts";
import { VoiceHint } from "@/components/VoiceHint";
import { AUDIO_ENABLED } from "@/lib/config";
import { hasRecording } from "@/lib/tts";

/** One session: due "recognize" (HU→UA) and "recall" (UA→HU) cards, shuffled together. */
export default function ReviewPage() {
  const [queue, setQueue] = useState<CardRow[] | null>(null);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(0);
  const [mistakes, setMistakes] = useState(false);
  const shownAt = useRef(Date.now());

  // A fresh series, or the saved unfinished one (lib/resume.ts).
  const start = useCallback(async (saved: SavedSeries | null) => {
    await seedCards();
    const back = saved ? await restoreSeries(saved, (keys) => db.cards.bulkGet(keys), (c: CardRow) => !!itemById(c.itemId)) : null;
    const mm = back ? !!saved?.mistakes : takeMistakeMode("review");
    setMistakes(mm);
    let all: CardRow[];
    if (back) all = back.rows;
    else {
      const [a, b] = mm
        ? await Promise.all([mistakeCards("recognize"), mistakeCards("recall")])
        : await Promise.all([sessionCards("recognize", 15, 6, 5), sessionCards("recall", 15, 6, 5)]);
      // Cards whose item left the content (a duplicate removed) are skipped, not shown as "done".
      all = [...a, ...b].filter((c) => itemById(c.itemId)).sort(() => Math.random() - 0.5);
    }
    setQueue(all);
    setI(back ? back.index : 0);
    setDone(back && typeof saved?.score === "number" ? saved.score : 0);
    setFlipped(false);
    shownAt.current = Date.now();
  }, []);
  const load = useCallback(() => start(null), [start]);

  const [offer, setOffer] = useResumeOffer("review", () => mistakeModeRequested("review"), load);
  useRememberSeries("review", queue, i, false, done, mistakes);

  const row = queue?.[i];
  const item = row ? itemById(row.itemId) : undefined;

  const grade = (g: Grade) => {
    if (!row) return;
    // Advance at once; the write runs in the background (a stuck IndexedDB must not freeze the buttons).
    const took = Date.now() - shownAt.current;
    queueWrite(() => answer(row, g, took));
    setDone((d) => d + 1);
    setFlipped(false);
    shownAt.current = Date.now();
    setI((n) => n + 1);
  };

  if (offer) {
    return (
      <ResumeOffer
        title="Картки"
        saved={offer}
        onContinue={() => {
          setOffer(null);
          start(offer);
        }}
        onRestart={() => {
          clearSeries("review");
          setOffer(null);
          load();
        }}
      />
    );
  }
  if (queue === null) return <p className="muted">Завантажую…</p>;

  if (!row || !item) {
    return (
      <SessionDone
        title="Картки"
        score={done}
        onAgain={load}
        step="review"
        mistakes={mistakes}
      />
    );
  }

  const front = row.exercise === "recognize" ? item.hu : item.ua;
  const back = row.exercise === "recognize" ? item.ua : item.hu;
  const intervals = previewIntervals(row);

  return (
    <>
      <div className="row">
        <span className="muted">{row.exercise === "recognize" ? "Що це означає?" : "Як це угорською?"}</span>
        <span className="grow" />
        <span className="muted count">
          {i + 1} / {queue.length}
        </span>
      </div>
      <div className="progress">
        <div style={{ width: `${(i / queue.length) * 100}%` }} />
      </div>

      <button className="card big" onClick={() => setFlipped(true)} style={{ width: "100%", cursor: "pointer" }}>
        {item.ctx && <CtxLine ctx={item.ctx} showUa={row.exercise === "recall" || flipped} />}
        <p className="hu">{front}</p>
        {flipped && (
          <>
            <p className="ua">{back}</p>
            {row.exercise === "recall" && <AltLine alt={item.alt} />}
            {item.example && (
              <p className="example">
                {item.example.hu}
                <br />
                {item.example.ua}
              </p>
            )}
          </>
        )}
        {!flipped && <p className="muted" style={{ marginTop: 16 }}>торкнись, щоб відкрити</p>}
      </button>

      {AUDIO_ENABLED && (
        <>
          <div className="row" style={{ marginBottom: 10 }}>
            <button className="btn ghost" onClick={() => speakItem(item.id, item.hu)}>
              🔊 Вимова
            </button>
          </div>
          <VoiceHint hasRecording={hasRecording(item.id)} />
        </>
      )}

      {flipped ? (
        <div className="grade">
          <button className="btn again" onClick={() => grade(Rating.Again)}>
            Не знаю <small>{intervals[Rating.Again]}</small>
          </button>
          <button className="btn hard" onClick={() => grade(Rating.Hard)}>
            Важко <small>{intervals[Rating.Hard]}</small>
          </button>
          <button className="btn good" onClick={() => grade(Rating.Good)}>
            Знаю <small>{intervals[Rating.Good]}</small>
          </button>
          <button className="btn" onClick={() => grade(Rating.Easy)}>
            Легко <small>{intervals[Rating.Easy]}</small>
          </button>
        </div>
      ) : null}
      {flipped ? (
        <p className="muted" style={{ fontSize: 13, textAlign: "center", margin: "8px 0 0" }}>
          Під кнопкою — через скільки картка повернеться: що краще знаєш, то рідше вона зʼявляється.
        </p>
      ) : (
        <button className="btn primary" onClick={() => setFlipped(true)}>
          Показати відповідь
        </button>
      )}
    </>
  );
}
