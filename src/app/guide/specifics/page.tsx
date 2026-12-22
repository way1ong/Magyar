"use client";
import { useEffect } from "react";
import { addRecent, specifics, takeTarget } from "@/lib/guide";
import { Examples, GuideBottom, GuideTop, Lead, useFocus } from "@/components/GuideUI";

const HREF = "/guide/specifics";

/** How Hungarian differs from Ukrainian: one collapsible entry per feature, its first sentence as the point. */
export default function GuideSpecificsPage() {
  const focus = useFocus();
  useEffect(() => {
    const t = takeTarget(HREF);
    if (t?.item) focus(t.item);
  }, [focus]);

  return (
    <>
      <GuideTop title="Чим угорська не схожа на українську" />
      {specifics.map((s) => (
        <details
          key={s.id}
          id={`g-${s.id}`}
          className="guide-item"
          onToggle={(e) => {
            if (e.currentTarget.open) addRecent({ href: HREF, item: s.id, label: s.title });
          }}
        >
          <summary>{s.title}</summary>
          <Lead text={s.text} />
          <Examples items={s.examples} />
        </details>
      ))}
      <GuideBottom />
    </>
  );
}
