import { isTwinSlot, type Person, type Tense } from "@/lib/conj";

/**
 * mentek, kértek: the present «ti» form is also the past «ők» form
 * (presPastTwin in lib/conj.ts). Shown under the present and past tables of
 * a verb in the guide and in the dictionary; both cells carry the class `twin`.
 * Kept apart from ConjGuide so the dictionary does not pull in guide.json.
 */
export function TwinNote({ form }: { form: string }) {
  const hu = (text: string) => (
    <span lang="hu" className="hu-w">
      {text}
    </span>
  );
  return (
    <p className="guide-note twin-note">
      <b className="twin" lang="hu">
        {form}
      </b>{" "}
      — і «{hu("ti")}» в теперішньому часі, і «{hu("ők")}» у минулому. Займенник зазвичай опускають, тож розрізняє контекст: {hu(`most ${form}`)} — це «ви» зараз,{" "}
      {hu(`tegnap ${form}`)} — «вони» вчора.
    </p>
  );
}

/** The class of a table cell that shows the twin form, if the verb has one. */
export const twinClass = (twin: string | null, tense: Tense, def: boolean, person: Person) => (twin && isTwinSlot({ tense, def, person }) ? "twin" : undefined);
