import Link from "next/link";
import { BackHome } from "./BackHome";

/** The two directions of the conjugation drill: build the form, or name the form you see. On every card: an unfinished series of either is kept. */
export function ConjModes({ at }: { at: "conj" | "forms" }) {
  return (
    <>
      <BackHome />
      <div className="conj-modes">
        <Link href="/conj" className={at === "conj" ? "on" : undefined} aria-current={at === "conj" ? "page" : undefined}>
          Склади форму
        </Link>
        <Link href="/forms" className={at === "forms" ? "on" : undefined} aria-current={at === "forms" ? "page" : undefined}>
          Впізнай форму
        </Link>
      </div>
    </>
  );
}
