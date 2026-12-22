"use client";
import { useEffect, useMemo, useState } from "react";
import { grammarSections } from "@/components/GrammarTables";
import { addRecent, remember, remembered, TABLE_CHIPS, takeTarget } from "@/lib/guide";
import { Chips, GuideBottom, GuideTop } from "@/components/GuideUI";

const HREF = "/guide/tables";

/** The grammar tables (alphabet, cases, possessives, pronouns…), one at a time, picked by chips. */
export default function GuideTablesPage() {
  const sections = useMemo(() => grammarSections(), []);
  const [ready, setReady] = useState(false);
  const [key, setKey] = useState("cases");

  useEffect(() => {
    const k = takeTarget(HREF)?.view ?? remembered("tables");
    if (k && sections.some((s) => s.key === k)) setKey(k);
    setReady(true);
  }, [sections]);

  useEffect(() => {
    if (ready) remember("tables", key);
  }, [ready, key]);

  const s = sections.find((x) => x.key === key) ?? sections[0];
  const label = (k: string) => TABLE_CHIPS[k] ?? sections.find((x) => x.key === k)?.title ?? k;

  return (
    <>
      <GuideTop title="Таблиці" />
      {ready && (
        <>
          <Chips
            label="Таблиця"
            items={sections.map((x) => ({ key: x.key, label: label(x.key) }))}
            value={s.key}
            onPick={(k) => {
              setKey(k);
              addRecent({ href: HREF, view: k, label: label(k) });
            }}
          />
          <h2 className="guide-h2">{s.title}</h2>
          {s.body}
        </>
      )}
      <GuideBottom />
    </>
  );
}
