// Reads the tokens of a comment's stored text, its mentions and images, past what Markdown quotes:
// a backslash pair, or a code span between equal runs of backticks in one paragraph.

/** A plain run of the text. */
interface PlainRun {
  kind: 'text';
  text: string;
}

/**
 * Reads the token at `at`, or null where none starts. A plain run stands for a malformed token,
 * which stays text and in which no other token starts.
 */
type TokenReader<T> = (text: string, at: number) => T | PlainRun | null;

/** Track the paragraph at each closing run so an unmatched backtick cannot span a blank line. */
function indexCodeFences(text: string) {
  const fences = new Map<number, { end: number; paragraph: number }[]>();
  let paragraph = 0;
  for (const { 0: run, index } of text.matchAll(/`+|(?:\r\n|\r(?!\n)|\n)[ \t]*[\r\n]/g)) {
    const end = index + run.length;
    if (run[0] !== '`') {
      paragraph = end;
      continue;
    }
    const ends = fences.get(run.length);
    if (ends) ends.push({ end, paragraph });
    else fences.set(run.length, [{ end, paragraph }]);
  }
  for (const ends of fences.values()) ends.reverse();
  return fences;
}

/** Walks quoted spans and complete tokens once. Only unquoted text can start a token. */
export function* scanTokens<T extends { text: string }>(text: string, read: TokenReader<T>) {
  let fences: ReturnType<typeof indexCodeFences> | undefined;
  let at = 0;
  while (at < text.length) {
    const char = text[at];
    if (char === '\\') {
      yield { start: at, end: at + 2 };
      at += 2;
      continue;
    }
    if (char === '`') {
      let runEnd = at + 1;
      while (text[runEnd] === '`') runEnd += 1;
      fences ??= indexCodeFences(text);
      const ends = fences.get(runEnd - at);
      let close = ends?.pop();
      while (close && close.end <= runEnd) close = ends?.pop();
      const end = close && close.paragraph <= at ? close.end : runEnd;
      if (end !== runEnd) yield { start: at, end };
      at = end;
      continue;
    }
    const token = read(text, at);
    if (!token) {
      at += 1;
      continue;
    }
    const end = at + token.text.length;
    yield { start: at, end, token };
    at = end;
  }
}

/** Splits text into its tokens and the plain runs between them, which join back into the text. */
export function splitTokens<T extends { kind: string; text: string }>(
  text: string,
  read: TokenReader<T>,
): (T | PlainRun)[] {
  const segments: (T | PlainRun)[] = [];
  let plain = 0;
  for (const { start, end, token } of scanTokens(text, read)) {
    if (!token || token.kind === 'text') continue;
    if (start > plain) segments.push({ kind: 'text', text: text.slice(plain, start) });
    segments.push(token);
    plain = end;
  }
  if (plain < text.length) segments.push({ kind: 'text', text: text.slice(plain) });
  return segments;
}
