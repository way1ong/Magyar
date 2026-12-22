"use client";
import { useEffect, useState } from "react";
import { isConjugable, type Tense } from "@/lib/conj";
import { stemByHu } from "@/lib/content";
import { searchItems } from "@/lib/dictionary";
import {
  addRecent, conjCards, irregular, IRREGULAR_VERBS, MODEL_VERBS, remember, remembered, takeTarget, VERB_VIEWS, verbItem,
  verbViewTitle, type VerbView,
} from "@/lib/guide";
import { Chips, GuideBottom, GuideTop, Hu, useFocus } from "@/components/GuideUI";
import { ConjCardView, EndingsTable, SampleForms, VerbForms } from "@/components/ConjGuide";

const HREF = "/guide/verbs";

/**
 * Verbs in the reference: one view per tense or mood (explanation cards, the
 * endings, the tense on three verbs), the irregular verbs picked by chips,
 * and every form of any verb of the course. The view, the irregular verb and
 * the verb last opened are remembered.
 */
export default function GuideVerbsPage() {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<VerbView>("basics");
  const [irr, setIrr] = useState("lenni");
  const [verb, setVerb] = useState("látni");
  const focus = useFocus();

  useEffect(() => {
    const t = takeTarget(HREF);
    const v = t?.view ?? remembered("verbs");
    if (VERB_VIEWS.some((x) => x.key === v)) setView(v as VerbView);
    const r = remembered("irr");
    if (r && IRREGULAR_VERBS.includes(r)) setIrr(r);
    const a = remembered("verb");
    if (a && stemByHu(a)) setVerb(a);
    if (t?.item) {
      if (t.view === "irregular") setIrr(t.item);
      else if (t.view === "any") setVerb(t.item);
      else focus(t.item);
    }
    setReady(true);
  }, [focus]);

  useEffect(() => {
    if (!ready) return;
    remember("verbs", view);
    remember("irr", irr);
    remember("verb", verb);
  }, [ready, view, irr, verb]);

  const pickView = (v: VerbView) => {
    setView(v);
    addRecent({ href: HREF, view: v, label: verbViewTitle(v) });
  };
  const pickIrr = (hu: string) => {
    setIrr(hu);
    addRecent({ href: HREF, view: "irregular", item: hu, label: hu });
  };
  const pickVerb = (hu: string) => {
    setVerb(hu);
    addRecent({ href: HREF, view: "any", item: hu, label: hu });
  };

  return (
    <>
      <GuideTop title="Дієслова" />
      {ready && (
        <>
          <Chips label="Розділ про дієслова" items={VERB_VIEWS.map((v) => ({ key: v.key, label: v.chip }))} value={view} onPick={pickView} />
          <h2 className="guide-h2">{verbViewTitle(view)}</h2>
          {view === "irregular" ? (
            <IrregularView hu={irr} onPick={pickIrr} />
          ) : view === "any" ? (
            <AnyVerbView hu={verb} onPick={pickVerb} />
          ) : (
            <TenseView view={view} />
          )}
        </>
      )}
      <GuideBottom />
    </>
  );
}

function TenseView({ view }: { view: VerbView }) {
  const tense = view as Tense;
  return (
    <>
      {conjCards
        .filter((c) => c.view === view)
        .map((c) => (
          <ConjCardView key={c.id} card={c} />
        ))}
      {view !== "basics" && <EndingsTable tense={tense} />}
      {view !== "basics" && <SampleForms tense={tense} />}
    </>
  );
}

function IrregularView({ hu, onPick }: { hu: string; onPick: (hu: string) => void }) {
  const fam = irregular.families.find((f) => f.verbs.includes(hu));
  return (
    <>
      <p className="guide-note">{irregular.intro}</p>
      <div className="verb-families">
        {irregular.families.map((f) => (
          <div key={f.title} className="verb-family">
            <span className="lbl">{f.title}</span>
            <div className="chips" role="tablist" aria-label={f.title}>
              {f.verbs.map((v) => (
                <button key={v} type="button" role="tab" lang="hu" aria-selected={v === hu} className={v === hu ? "on" : undefined} onClick={() => onPick(v)}>
                  {v}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {fam && (
        <p className="guide-family">
          <Hu text={fam.text} />
        </p>
      )}
      <VerbForms item={verbItem(hu)} tip={irregular.tips[hu]} />
    </>
  );
}

function AnyVerbView({ hu, onPick }: { hu: string; onPick: (hu: string) => void }) {
  const [q, setQ] = useState("");
  const found = q.trim() ? searchItems(q, 120).filter(isConjugable).slice(0, 8) : [];
  const model = MODEL_VERBS.find(([m]) => m === hu);
  return (
    <>
      <p className="guide-note">Зразки за типом основи: кожен показує свою особливість.</p>
      <div className="chips" role="tablist" aria-label="Зразки дієслів">
        {MODEL_VERBS.map(([m]) => (
          <button key={m} type="button" role="tab" lang="hu" aria-selected={m === hu} className={m === hu ? "on" : undefined} onClick={() => onPick(m)}>
            {m}
          </button>
        ))}
      </div>
      <input
        type="search"
        className="dictation-input"
        style={{ fontSize: 16, marginBottom: 8 }}
        placeholder="Інше дієслово: olvas, читати…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-label="Знайти дієслово"
      />
      {q.trim() && !found.length && <p className="muted">Такого дієслова в курсі нема.</p>}
      {found.map((it) => (
        <button
          key={it.id}
          type="button"
          className="guide-hit"
          onClick={() => {
            onPick(it.hu);
            setQ("");
          }}
        >
          <b lang="hu">{it.hu}</b> — {it.ua}
        </button>
      ))}
      <VerbForms item={verbItem(hu)} tip={model ? `Зразок: ${model[1]}.` : undefined} />
    </>
  );
}
