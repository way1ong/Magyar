"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { isTransitive } from "@/lib/conj";
import { addRecent, remember, remembered, takeTarget } from "@/lib/guide";
import { allVerbs, GROUPINGS, kinOf, presentShort, searchVerbs, verbById, verbGroups, type VerbGrouping } from "@/lib/verbgroups";
import { Chips, GuideBottom, GuideTop, Hu } from "@/components/GuideUI";
import { VerbForms } from "@/components/ConjGuide";
import type { Item } from "@/lib/types";

const HREF = "/guide/all-verbs";
const FOUND_MAX = 40;

/**
 * Every verb of the course: a search (infinitive, translation or any form) and
 * one grouping at a time. A tapped verb opens in place, under its row, with all
 * its forms, so the list keeps its position.
 */
export default function AllVerbsPage() {
  const [ready, setReady] = useState(false);
  const [kind, setKind] = useState<VerbGrouping>("topic");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [verb, setVerb] = useState<string | null>(null);
  const scrollTo = useRef<string | null>(null);

  useEffect(() => {
    const t = takeTarget(HREF);
    const k = remembered("allverbs");
    if (GROUPINGS.some((g) => g.key === k)) setKind(k as VerbGrouping);
    const target = t?.item ? allVerbs.find((v) => v.hu === t.item) : undefined;
    if (target) {
      setQ(target.hu);
      setVerb(target.id);
    }
    setReady(true);
  }, []);

  // Opening one closes another, which may stand above: bring the opened heading back into view.
  useEffect(() => {
    if (!scrollTo.current) return;
    document.getElementById(scrollTo.current)?.scrollIntoView({ block: "start" });
    scrollTo.current = null;
  }, [group, verb]);

  const found = useMemo(() => searchVerbs(q), [q]);
  const groups = useMemo(() => (ready ? verbGroups(kind) : []), [ready, kind]);

  const pickVerb = (item: Item) => {
    const open = verb !== item.id;
    setVerb(open ? item.id : null);
    if (!open) return;
    scrollTo.current = `v-${item.id}`;
    addRecent({ href: HREF, item: item.hu, label: item.hu });
  };
  const pickGroup = (key: string) => {
    const open = group !== key;
    setVerb(null);
    setGroup(open ? key : null);
    if (open) scrollTo.current = `vg-${key}`;
  };
  const openKin = (item: Item) => {
    setQ(item.hu);
    setVerb(item.id);
    scrollTo.current = `v-${item.id}`;
  };
  const row = (item: Item, note?: string) => <VerbRow key={item.id} item={item} note={note} open={verb === item.id} onPick={pickVerb} onKin={openKin} />;

  return (
    <>
      <GuideTop title="Усі дієслова" />
      <p className="guide-note">
        {allVerbs.length} дієслів курсу. Торкнись дієслова, щоб побачити всі форми. Позначка <span className="azt" lang="hu">azt</span> — може мати прямий обʼєкт, тож
        має й означену відміну.
      </p>
      <input
        type="search"
        className="dictation-input"
        style={{ fontSize: 17, marginBottom: 12 }}
        placeholder="Пошук: olvasni, читати, mész…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setVerb(null);
        }}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-label="Пошук дієслова"
      />
      {q.trim() ? (
        <>
          <button type="button" className="btn ghost verb-reset" onClick={() => (setQ(""), setVerb(null))}>
            ← До всіх груп
          </button>
          {!found.length && <p className="muted">Такого дієслова в курсі нема. Можна писати без довгих голосних: nezni, mesz.</p>}
          <div className="verb-list">{found.slice(0, FOUND_MAX).map((h) => row(h.item, h.form))}</div>
          {found.length > FOUND_MAX && <p className="muted guide-more">і ще {found.length - FOUND_MAX}: уточни запит</p>}
        </>
      ) : (
        ready && (
          <>
            <Chips
              label="Як згрупувати дієслова"
              items={GROUPINGS}
              value={kind}
              onPick={(k) => {
                setKind(k);
                setGroup(null);
                setVerb(null);
                remember("allverbs", k);
              }}
            />
            {groups.map((g, i) => {
              const open = group === g.key;
              return (
                <section key={g.key}>
                  {g.section && g.section !== groups[i - 1]?.section && <h2 className="guide-h2 verb-section">{g.section}</h2>}
                  <button type="button" id={`vg-${g.key}`} className={open ? "verb-group on" : "verb-group"} aria-expanded={open} onClick={() => pickGroup(g.key)}>
                    <b lang={/^[А-ЯІЇЄҐ]/.test(g.title) ? undefined : "hu"}>{g.title}</b>
                    <span className="muted">{g.verbs.length}</span>
                  </button>
                  {open && (
                    <div className="verb-list">
                      {g.hint && (
                        <p className="guide-note">
                          <Hu text={g.hint} />
                        </p>
                      )}
                      {g.verbs.map((v) => row(v, kind === "change" ? presentShort(v) : undefined))}
                    </div>
                  )}
                </section>
              );
            })}
          </>
        )
      )}
      <GuideBottom />
    </>
  );
}

function VerbRow({ item, note, open, onPick, onKin }: { item: Item; note?: string; open: boolean; onPick: (v: Item) => void; onKin: (v: Item) => void }) {
  const kin = open ? kinOf(item) : [];
  return (
    <div id={`v-${item.id}`} className={open ? "verb-row on" : "verb-row"}>
      <button type="button" aria-expanded={open} onClick={() => onPick(item)}>
        <span>
          <b lang="hu">{item.hu}</b> — {item.ua}
          {note && (
            <small className="muted" lang="hu">
              {note}
            </small>
          )}
        </span>
        {isTransitive(item) && (
          <span className="azt" lang="hu">
            azt
          </span>
        )}
      </button>
      {open && (
        <div className="verb-open">
          {item.example && (
            <p className="guide-note">
              <span className="hu-w" lang="hu">
                {item.example.hu}
              </span>{" "}
              — {item.example.ua}
            </p>
          )}
          <VerbForms item={verbById.get(item.id) ?? item} />
          {kin.length > 0 && (
            <>
              <p className="guide-sub">Та сама основа, інший префікс</p>
              <div className="chips">
                {kin.map((v) => (
                  <button key={v.id} type="button" lang="hu" onClick={() => onKin(v)}>
                    {v.hu}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
