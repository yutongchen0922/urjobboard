import type { Tone } from "@/lib/score";

/** The fit score on a grainy gradient orb. Tone sets the palette: warm for strong fits, lilac for maybes, stone for weak, grey for dealbreakers. */
export function Orb({ score, tone, size = 52 }: { score: number; tone: Tone; size?: number }) {
  const disc = Math.round(size * 0.52);
  return (
    <span className="orb" data-tone={tone} style={{ width: size, height: size }} aria-label={`Fit ${score} of 100`}>
      <span style={{ width: disc, height: disc, fontSize: Math.max(12, Math.round(disc * 0.42)), fontWeight: 500 }}>{score}</span>
    </span>
  );
}
