"use client";
import { useEffect } from "react";
import { addRecent, takeTarget, termId, terms } from "@/lib/guide";
import { Examples, GuideBottom, GuideTop, Hu, Lead, useFocus } from "@/components/GuideUI";

const HREF = "/guide/terms";

/** The grammar terms the app uses, with examples and how each differs from Ukrainian. */
export default function GuideTermsPage() {
  const focus = useFocus();
  useEffect(() => {
    const t = takeTarget(HREF);
    if (t?.item) focus(t.item);
  }, [focus]);

  return (
    <>
      <GuideTop title="Словник термінів" />
      {terms.map((t) => (
        <details
          key={t.term}
          id={`g-${termId(t)}`}
          className="guide-item"
          onToggle={(e) => {
            if (e.currentTarget.open) addRecent({ href: HREF, item: termId(t), label: t.term });
          }}
        >
          <summary>{t.term}</summary>
          <Lead text={t.def} />
          <Examples items={t.examples} />
          {t.diff && (
            <p className="guide-diff">
              <span className="muted">Відмінність від української: </span>
              <Hu text={t.diff} />
            </p>
          )}
        </details>
      ))}
      <GuideBottom />
    </>
  );
}
