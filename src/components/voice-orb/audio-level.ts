// How loud a waveform is and its envelope over time, without React (UIC-VOICE-ORB-3).

export interface AudioLevelOptions {
  /** How much louder a level must read to show, so silence stays still. Defaults to 0.02. */
  floor?: number | undefined;
  /** Multiplies the loudness before it is clamped to 1, since speech rarely fills the range. Defaults to 3. */
  gain?: number | undefined;
  /** How many milliseconds of loudness the level averages, so it swells and settles smoothly. Defaults to 500. */
  window?: number | undefined;
}

/** The loudness of one window of a waveform: its root mean square times the gain, from 0 to 1. */
export function measureLevel(
  samples: Uint8Array,
  { floor = 0.02, gain = 3 }: AudioLevelOptions = {},
) {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const sample of samples) {
    const centred = (sample - 128) / 128;
    sum += centred * centred;
  }
  const loudness = Math.sqrt(sum / samples.length);
  const level = loudness * gain;
  // A gain that gives no finite, positive level, such as a negative one or NaN, is silence.
  return loudness < floor || !Number.isFinite(level) || level <= 0 ? 0 : Math.min(1, level);
}

/** What an envelope keeps of each frame: when it began and ended, and the loudness heard. */
interface HeardSpan {
  readonly from: number;
  readonly to: number;
  readonly loudness: number;
}

/**
 * An envelope of loudness: fed the time in milliseconds and the loudness heard then, it returns the
 * mean loudness over the last `window` milliseconds, counting the time before the first as silence.
 * A sound therefore takes the window to reach its full level and the window to fall silent. A time
 * earlier than the last, such as a new clock's, starts the envelope again from silence,
 * and a reading counts for at most a fifth of the window before it, so a gap is silence.
 */
export function createEnvelope(window = 500): (at: number, loudness: number) => number {
  let spans: HeardSpan[] = [];
  let last: number | undefined;
  return (at, loudness) => {
    if (last !== undefined && at < last) spans = [];
    // A reading stands for at most a fifth of the window before it; the rest of a gap, such as
    // a hidden tab's, is silence.
    if (last !== undefined && at > last) {
      spans.push({ from: Math.max(last, at - window / 5), to: at, loudness });
    }
    last = at;
    const start = at - window;
    spans = spans.filter((span) => span.to > start);
    let total = 0;
    for (const span of spans) total += span.loudness * (span.to - Math.max(span.from, start));
    return Math.min(1, total / window);
  };
}
