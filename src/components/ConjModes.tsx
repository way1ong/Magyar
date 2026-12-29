import Link from "next/link";

/** The two directions of the conjugation drill: build the form, or name the form you see. */
export function ConjModes({ at }: { at: "conj" | "forms" }) {
  return (
    <div className="conj-modes">
      <Link href="/conj" className={at === "conj" ? "on" : undefined} aria-current={at === "conj" ? "page" : undefined}>
        Склади форму
      </Link>
      <Link href="/forms" className={at === "forms" ? "on" : undefined} aria-current={at === "forms" ? "page" : undefined}>
        Впізнай форму
      </Link>
    </div>
  );
}
