import type { Tone } from "@/lib/score";

/** The fit score as a plain number. Tone sets the tint: green strong, amber maybe, grey weak, red dealbreaker. */
export function Score({ score, tone }: { score: number; tone: Tone }) {
  return <span className="score" data-tone={tone} aria-label={`Fit ${score} of 100`}>{score}</span>;
}
