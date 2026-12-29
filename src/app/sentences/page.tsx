"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHome } from "@/components/BackHome";
import { SessionDone } from "@/components/SessionDone";
import { CtxLine } from "@/components/CtxLine";
import { ResumeOffer } from "@/components/ResumeOffer";
import { clearSeries, isScore, restoreSeries, useRememberSeries, useResumeOffer, type SavedSeries } from "@/lib/resume";
import { HELD_BACK_TEXT, heldBack } from "@/lib/readiness";
import { mistakeCards, mistakeModeRequested, takeMistakeMode } from "@/lib/mistakes";
import { sameOrder, sentenceTaskById, type SentenceTask } from "@/lib/sentences";
import { answer, Rating, sessionCards, type Grade } from "@/lib/scheduler";
import { queueWrite } from "@/lib/writes";
import { db, type CardRow } from "@/lib/db";
import { seedCards } from "@/lib/seed";
import { speak } from "@/lib/tts";
import { getTypingMode, shouldType, type TypingMode } from "@/lib/settings";
import { HuInput } from "@/components/HuInput";
import { normalize, stripAccents } from "@/lib/dictation";

const FAST_MS = 15000;

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Word-order drill: the translation is shown, the Hungarian words are
 * shuffled into tiles; tap them into the answer line. A full line is
 * checked at once: right on the first try → Good (fast → Easy), right after
 * a wrong try → Hard, revealed → Again. The note explains the order.
 */
export default function SentencesPage() {
  const [queue, setQueue] = useState<CardRow[] | null>(null);
  const [held, setHeld] = useState(false);
  const [i, setI] = useState(0);
  // Placed tile indices are kept together with the card they belong to, so a
  // new card never reads them against its own (shorter) tile set.
  const [placedFor, setPlacedFor] = useState<{ key: string; idx: number[] }>({ key: "", idx: [] });
  const [outcome, setOutcome] = useState<"right" | "wrong" | "revealed" | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [mistakeMode, setMistakeMode] = useState(false);
  const [mode, setMode] = useState<TypingMode>("auto");
  const [typed, setTyped] = useState("");
  const shownAt = useRef(Date.now());

  // A fresh series, or the saved unfinished one (lib/resume.ts).
  const start = useCallback(async (saved: SavedSeries | null) => {
    await seedCards();
    setMode(await getTypingMode());
    const back = saved ? await restoreSeries(saved, (keys) => db.cards.bulkGet(keys), (c: CardRow) => !!sentenceTaskById(c.itemId)) : null;
    const mm = back ? !!saved?.mistakes : takeMistakeMode("sentence");
    setMistakeMode(mm);
    const q = back ? back.rows : shuffle((await (mm ? mistakeCards("sentence") : sessionCards("sentence", 20, 8))).filter((c) => sentenceTaskById(c.itemId)));
    setHeld(!back && !q.length && !mm ? await heldBack("sentence") : false);
    setQueue(q);
    setI(back ? back.index : 0);
    setScore(back && isScore(saved?.score) ? saved.score : { right: 0, total: 0 });
    setPlacedFor({ key: "", idx: [] });
    setOutcome(null);
    setMistakes(0);
    shownAt.current = Date.now();
  }, []);
  const load = useCallback(() => start(null), [start]);

  const [offer, setOffer] = useResumeOffer("sentence", () => mistakeModeRequested("sentence"), load);
  useRememberSeries("sentence", queue, i, outcome === "right" || outcome === "revealed", score, mistakeMode);

  const row = queue?.[i];
  const task: SentenceTask | undefined = row ? sentenceTaskById(row.itemId) : undefined;
  const cardKey = row ? `${i}:${row.key}` : "";

  // Tiles are shuffled once per showing; a tile is a word plus its original index (duplicates stay distinct).
  const tiles = useMemo(() => {
    if (!task) return [];
    const t = task.words.map((w, n) => ({ w, n }));
    let s = shuffle(t);
    if (t.length > 2 && s.every((x, k) => x.n === k)) s = shuffle(t);
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cardKey identifies the showing
  }, [cardKey]);

  useEffect(() => {
    setOutcome(null);
    setMistakes(0);
    setTyped("");
    shownAt.current = Date.now();
  }, [cardKey]);
  const placed = placedFor.key === cardKey ? placedFor.idx : [];
  const setPlaced = (idx: number[]) => setPlacedFor({ key: cardKey, idx });

  if (offer) {
    return (
      <ResumeOffer
        back={{ href: "/", label: "На головну" }}
        title="Речення"
        saved={offer}
        onContinue={() => {
          setOffer(null);
          start(offer);
        }}
        onRestart={() => {
          clearSeries("sentence");
          setOffer(null);
          load();
        }}
      />
    );
  }
  if (queue === null) return <p className="muted">Завантажую…</p>;
  if (!row || !task) return <SessionDone title="Речення" score={score} onAgain={load} step="sentence" mistakes={mistakeMode} heldBack={held ? HELD_BACK_TEXT.sentence : undefined} />;

  const done = outcome === "right" || outcome === "revealed";
  const answerWords = placed.map((k) => tiles[k]?.w ?? "");
  const typing = shouldType(mode, row);

  const grade = async (rating: Grade, right: boolean) => {
    setScore((s) => ({ right: s.right + (right ? 1 : 0), total: s.total + 1 }));
    const took = Date.now() - shownAt.current;
    queueWrite(() => answer(row, rating, took));
    if (right) speak(task.hu);
  };

  const check = async (next: number[]) => {
    const words = next.map((k) => tiles[k]?.w ?? "");
    if (sameOrder(words, task.words)) {
      setOutcome("right");
      const took = Date.now() - shownAt.current;
      await grade(mistakes ? Rating.Hard : took < FAST_MS ? Rating.Easy : Rating.Good, true);
    } else {
      setOutcome("wrong");
      setMistakes((m) => m + 1);
    }
  };

  const place = (k: number) => {
    if (done || placed.includes(k)) return;
    const next = [...placed, k];
    setPlaced(next);
    setOutcome(null);
    if (next.length === tiles.length) check(next);
  };
  const unplace = (pos: number) => {
    if (done) return;
    setPlaced(placed.filter((_, p) => p !== pos));
    setOutcome(null);
  };
  // Typing: the whole sentence; punctuation and case are ignored, long vowels only → Hard.
  const checkTyped = () => {
    if (done || !typed.trim()) return;
    const a = normalize(typed);
    const b = normalize(task.hu);
    if (a === b) {
      setOutcome("right");
      const took = Date.now() - shownAt.current;
      grade(mistakes ? Rating.Hard : took < FAST_MS * 2 ? Rating.Easy : Rating.Good, true);
    } else if (stripAccents(a) === stripAccents(b)) {
      setOutcome("right");
      grade(Rating.Hard, true);
    } else {
      setOutcome("wrong");
      setMistakes((m) => m + 1);
    }
  };
  const reveal = async () => {
    if (done) return;
    setOutcome("revealed");
    // Keep the learner's own attempt on the line so it can be compared with
    // the answer below; only an empty line gets filled with the right order.
    if (placed.length === 0) setPlaced(task.words.map((_, n) => tiles.findIndex((t) => t.n === n)));
    await grade(Rating.Again, false);
  };
  const nextCard = () => setI((n) => n + 1);

  const color = outcome === "right" ? "var(--ok)" : outcome === "wrong" ? "var(--bad)" : outcome === "revealed" ? "var(--warn)" : undefined;
  // After a wrong try or a reveal, words that sit in the wrong slot are red,
  // the ones already in place keep the line colour.
  const misplaced = (pos: number) => (outcome === "wrong" || outcome === "revealed") && answerWords[pos]?.toLowerCase() !== task.words[pos]?.toLowerCase();
  const complete = answerWords.length === tiles.length;

  return (
    <>
      <BackHome />
      <div className="row">
        <span className="muted">Речення · склади речення зі слів</span>
        <span className="grow" />
        <span className="muted count">
          {i + 1} / {queue.length}
        </span>
      </div>
      <div className="progress">
        <div style={{ width: `${(i / queue.length) * 100}%` }} />
      </div>

      <div className="card big" style={{ paddingTop: 18, paddingBottom: 18 }}>
        {task.ctx && <CtxLine ctx={task.ctx} showUa />}
        <p className="ua" style={{ fontSize: 22, margin: 0 }}>{task.ua}</p>
        {typing ? (
          <HuInput id="sentence-input" value={typed} onChange={setTyped} onEnter={() => (done ? nextCard() : checkTyped())} disabled={done} done={done} focusKey={cardKey} placeholder="напиши речення угорською…" />
        ) : (
        <div className="sentence-line" style={{ borderColor: color }} lang="hu">
          {answerWords.length === 0 && <span className="muted">торкайся слів у потрібному порядку</span>}
          {answerWords.map((w, pos) => (
            <span key={pos} style={{ whiteSpace: "nowrap" }}>
              <button className="tile placed" onClick={() => unplace(pos)} disabled={done} style={{ color: misplaced(pos) ? "var(--bad)" : color }}>
                {pos === 0 ? w[0].toUpperCase() + w.slice(1) : w}
              </button>
              {complete && pos === answerWords.length - 1 && <span style={{ color }}>{task.end}</span>}
            </span>
          ))}
        </div>
        )}
        {outcome === "wrong" && <p className="muted" style={{ margin: "6px 0 0", color: "var(--bad)" }}>{typing ? "Не так — спробуй ще або натисни «Показати»." : "Не той порядок — червоні слова не на своєму місці; торкнись слова, щоб прибрати його."}</p>}
        {outcome === "revealed" && !typing && answerWords.some((_, pos) => misplaced(pos)) && <p className="muted" style={{ margin: "6px 0 0" }}>Твій варіант угорі (червоні слова не на своєму місці), правильний — нижче.</p>}
        {done && (
          <>
            <p className="example" lang="hu" style={{ color, fontSize: 22, margin: "10px 0 4px" }}>{task.hu}</p>
            <p className="muted" style={{ fontSize: 15, margin: 0 }}>{task.note}</p>
          </>
        )}
      </div>

      {done ? (
        <button className="btn primary" onClick={nextCard} style={{ marginBottom: 12 }} ref={(el) => el?.scrollIntoView({ block: "nearest" })}>
          Далі
        </button>
      ) : typing ? (
        <div className="row" style={{ marginBottom: 12 }}>
          <button className="btn ghost" onClick={reveal}>
            Показати
          </button>
          <button className="btn primary" onClick={checkTyped} disabled={!typed.trim()}>
            Перевірити
          </button>
        </div>
      ) : (
        <div className="row" style={{ marginBottom: 12 }}>
          <button className="btn ghost" onClick={() => { setPlaced([]); setOutcome(null); }} disabled={!placed.length}>
            Скинути
          </button>
          <button className="btn ghost" onClick={reveal}>
            Показати
          </button>
        </div>
      )}

      {!typing && (
      <div className="tiles" lang="hu">
        {tiles.map((t, k) => (
          <button key={k} className={`tile${placed.includes(k) ? " used" : ""}`} onClick={() => place(k)} disabled={done || placed.includes(k)}>
            {t.w}
          </button>
        ))}
      </div>
      )}
    </>
  );
}
