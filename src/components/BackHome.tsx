import Link from "next/link";

/** The way back at the top of an exercise that has no tab of its own. The series stays saved (lib/resume.ts). */
export function BackHome() {
  return (
    <Link href="/" className="guide-back back-home">
      ← На головну
    </Link>
  );
}
