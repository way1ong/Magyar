"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { allItems, allPatterns } from "@/lib/content";
import { isConjugable } from "@/lib/conj";
import { addRecent, goTo, recentEntries, specifics, takeQuery, terms, type GuideTarget, type RecentEntry } from "@/lib/guide";
import { GuideResults, type Hit } from "@/components/GuideSearch";

/** Shortcuts to what is looked up most often, one tap from «Ще». */
const TILES: { icon: string; title: string; hint: string; target: GuideTarget }[] = [
  { icon: "⚡", title: "Неправильні дієслова", hint: "lenni, menni, jönni, enni, inni…", target: { href: "/guide/verbs", view: "irregular" } },
  { icon: "🎯", title: "Означена чи неозначена", hint: "olvasok чи olvasom, Szeretlek", target: { href: "/guide/verbs", view: "basics", item: "def" } },
  { icon: "📋", title: "Відмінки", hint: "-t, -ban, -ba, -ból… на трьох словах", target: { href: "/guide/tables", view: "cases" } },
  { icon: "🧭", title: "Суфікси місця", hint: "де? куди? звідки? 3 × 3", target: { href: "/guide/suffixes", view: "local" } },
  { icon: "👤", title: "Присвійні", hint: "házam, házad, háza…", target: { href: "/guide/tables", view: "possessive" } },
  { icon: "⏪", title: "Минулий час", hint: "-t чи -ott: три групи", target: { href: "/guide/verbs", view: "past" } },
  { icon: "❗", title: "Наказовий спосіб", hint: "várj, nézz, fizess, menj el", target: { href: "/guide/verbs", view: "imp" } },
];

const SECTIONS = [
  { href: "/guide/verbs", icon: "🏃", title: "Дієслова", hint: "часи й способи, неправильні, будь-яке дієслово" },
  { href: "/guide/all-verbs", icon: "🔤", title: "Усі дієслова", hint: `${allItems.filter(isConjugable).length} дієслів курсу з усіма формами: за темою, змінами, префіксом` },
  { href: "/guide/tables", icon: "📊", title: "Таблиці", hint: "алфавіт, відмінки, присвійні, займенники, числа, час" },
  { href: "/guide/suffixes", icon: "🧩", title: "Суфікси", hint: `${allPatterns.length} суфіксів за групами` },
  { href: "/guide/specifics", icon: "🆚", title: "Чим угорська не схожа на українську", hint: `${specifics.length} особливостей` },
  { href: "/guide/terms", icon: "📘", title: "Словник термінів", hint: `${terms.length} термінів: основа, відмінок, артикль…` },
];

/**
 * The reference hub: one search over everything, shortcuts, the places opened
 * last, and the five sections, each on its own page (lib/guide.ts).
 */
export default function GuidePage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<RecentEntry[]>([]);

  useEffect(() => {
    setRecent(recentEntries());
    const saved = takeQuery();
    if (saved) setQ(saved);
  }, []);

  const openHit = (h: Hit) => {
    addRecent({ ...h.target, label: h.recent });
    goTo(h.target, router.push, q);
  };
  const searching = q.trim().length > 0;

  return (
    <>
      <h1 className="title">Довідка</h1>
      <input
        id="guide-search"
        type="search"
        className="dictation-input"
        style={{ fontSize: 17, marginBottom: 14 }}
        placeholder="Пошук: mész, -ból, артикль, наказ…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-label="Пошук у довідці"
      />

      {searching ? (
        <GuideResults query={q} onGo={openHit} />
      ) : (
        <>
          <h2 className="guide-h2">Часто потрібне</h2>
          <div className="guide-tiles">
            {TILES.map((t) => (
              <button key={t.title} type="button" className="guide-tile" onClick={() => goTo(t.target, router.push)}>
                <span className="ic" aria-hidden>
                  {t.icon}
                </span>
                <b>{t.title}</b>
                <small>{t.hint}</small>
              </button>
            ))}
          </div>

          {recent.length > 0 && (
            <>
              <h2 className="guide-h2">Останні</h2>
              <div className="chips">
                {recent.map((r) => (
                  <button key={r.label} type="button" onClick={() => goTo(r, router.push)}>
                    {r.label}
                  </button>
                ))}
              </div>
            </>
          )}

          <h2 className="guide-h2">Розділи</h2>
          <nav className="guide-menu" aria-label="Розділи довідки">
            {SECTIONS.map((s) => (
              <Link key={s.href} href={s.href}>
                <span className="ic" aria-hidden>
                  {s.icon}
                </span>
                <span>
                  <b>{s.title}</b>
                  <small>{s.hint}</small>
                </span>
              </Link>
            ))}
          </nav>
        </>
      )}

      <Link href="/settings" className="btn ghost" style={{ marginTop: 20 }}>
        ← Назад до «Ще»
      </Link>
    </>
  );
}
