"use client";
import { useEffect, useMemo, useState } from "react";
import { allPatterns, patternById, patternShort } from "@/lib/content";
import { suffixFamily } from "@/lib/suffixnotes";
import { addRecent, remember, remembered, SUFFIX_GROUPS, suffixGroupOf, takeTarget } from "@/lib/guide";
import type { Pattern } from "@/lib/types";
import { Chips, Examples, GuideBottom, GuideTop, useFocus } from "@/components/GuideUI";
import { SuffixNoteBody } from "@/components/SuffixMore";

const HREF = "/guide/suffixes";

/**
 * Every suffix of the app by group (place, other cases, plural and
 * possessive, new words from nouns, adjectives, numbers, verbs). The place
 * group opens with the 3 × 3 table; a tap on a cell opens that suffix.
 */
export default function GuideSuffixesPage() {
  const groups = useMemo(() => {
    const list = SUFFIX_GROUPS.map((g) => ({ ...g, patterns: g.ids.map((id) => patternById(id)).filter((p): p is Pattern => !!p) }));
    const other = allPatterns.filter((p) => suffixGroupOf(p.id) === "other");
    return other.length ? [...list, { key: "other", chip: "Інші", title: "Інші суфікси", ids: [], patterns: other }] : list;
  }, []);
  const [ready, setReady] = useState(false);
  const [group, setGroup] = useState("local");
  const focus = useFocus();

  useEffect(() => {
    const t = takeTarget(HREF);
    const g = t?.view ?? remembered("suffixes");
    if (g && groups.some((x) => x.key === g)) setGroup(g);
    if (t?.item) focus(t.item);
    setReady(true);
  }, [groups, focus]);

  useEffect(() => {
    if (ready) remember("suffixes", group);
  }, [ready, group]);

  const g = groups.find((x) => x.key === group) ?? groups[0];
  const fam = g.key === "local" ? suffixFamily("suf-inessive") : null;

  return (
    <>
      <GuideTop title="Суфікси" />
      {ready && (
        <>
          <Chips
            label="Група суфіксів"
            items={groups.map((x) => ({ key: x.key, label: x.chip }))}
            value={g.key}
            onPick={(k) => {
              setGroup(k);
              addRecent({ href: HREF, view: k, label: `Суфікси: ${groups.find((x) => x.key === k)?.chip ?? k}` });
            }}
          />
          <p className="guide-note">{g.title}</p>
          {fam && (
            <table className="family-table pick" lang="hu">
              <caption lang="uk">Натисніть суфікс, щоб відкрити пояснення</caption>
              <thead>
                <tr>
                  <th />
                  {fam.cols.map((c) => (
                    <th key={c} lang="uk">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fam.rows.map((r) => (
                  <tr key={r.label}>
                    <th lang="uk">{r.label}</th>
                    {r.cells.map(([id, label]) => (
                      <td key={id}>
                        <button type="button" onClick={() => focus(id)}>
                          {label}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {g.patterns.map((p) => (
            <details
              key={p.id}
              id={`g-${p.id}`}
              className="guide-item"
              onToggle={(e) => {
                if (e.currentTarget.open) addRecent({ href: HREF, view: g.key, item: p.id, label: p.name });
              }}
            >
              <summary>
                <span>
                  <b lang="hu">{p.name}</b> — {patternShort(p)}
                </span>
              </summary>
              <p>{p.meaning}</p>
              <div className="why" style={{ marginBottom: 8 }}>
                <SuffixNoteBody pattern={p} />
              </div>
              <Examples items={p.examples.slice(0, 5).map((e) => ({ hu: e.result, ua: e.ua }))} />
            </details>
          ))}
        </>
      )}
      <GuideBottom />
    </>
  );
}
