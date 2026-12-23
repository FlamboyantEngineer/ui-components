import type { CodeTokenizer } from './code-layers.js';
import { type CodeScanStep, scanAll, tokensBetween } from './code-scan.js';
import { readJsonToken } from './json-text.js';

export type CodeLanguage =
  | 'text'
  | 'json'
  | 'javascript'
  | 'typescript'
  | 'html'
  | 'css'
  | 'sql'
  | 'python'
  | 'java'
  | 'markdown'
  | 'c'
  | 'cpp'
  | 'yaml'
  | 'xml'
  | 'shell';
export interface CodeSyntaxRule {
  /** Styling token kind, such as keyword, string, number or comment. */
  type: string;
  /** Matched at the current offset; flags are preserved except g and y. Empty matches are ignored. */
  pattern: RegExp;
}
export type CodeSyntax = readonly CodeSyntaxRule[];

// Every rule's reading depends only on the text from just before its start to just past its token,
// or to its line's end, so the editor's rescan after an edit (from the line above it) gives the
// same tokens as a whole scan, and a quote typed far below never changes a token above. A quote
// that is not closed ends at its line's end; a form that spans lines (template literals, triple
// quotes, block comments, CDATA) runs to the end of the text when it is not closed.

/** The letters, marks and digits a word is made of in every script: `\w` knows only ASCII ones. */
const wordLetters = String.raw`\p{L}\p{M}\p{N}_`;

/**
 * One of `words` standing alone. A word's edge is Unicode's, not the ASCII one of `\b`: a keyword or
 * digit inside a name such as `déclassé` or `é1` is part of the name.
 */
function wholeWord(words: string, flags = ''): RegExp {
  return new RegExp(`(?<![${wordLetters}$])(?:${words})(?![${wordLetters}$])`, `${flags}u`);
}

/** A word, which may hold `-` and `extra`, just before `sign`; read once, never shorter. */
function wordBefore(extra: string, sign: string): RegExp {
  return new RegExp(String.raw`(?=([${wordLetters}${extra}\-]+))\1(?=[ \t]*${sign})`, 'u');
}

/** A string in `quote` marks that ends at its line's end when it is not closed. */
function lineString(quote: string): string {
  return `${quote}(?:\\\\[\\s\\S]?|[^${quote}\\\\\\n])*(?:${quote}|(?=\\n)|$)`;
}

const lineQuoted = `${lineString('"')}|${lineString("'")}`;
const quoted: CodeSyntaxRule = {
  type: 'string',
  pattern: new RegExp(`${lineQuoted}|\`(?:\\\\[\\s\\S]?|[^\`\\\\])*(?:\`|$)`),
};
const numeric: CodeSyntaxRule = {
  type: 'number',
  pattern: wholeWord(String.raw`0[xob][\da-f]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?`, 'i'),
};
const comment: CodeSyntaxRule = { type: 'comment', pattern: /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*/ };
const js: CodeSyntax = [
  comment,
  quoted,
  numeric,
  {
    type: 'keyword',
    pattern: wholeWord(
      'async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|false|finally|for|from|function|if|import|in|instanceof|let|new|null|of|return|static|super|switch|this|throw|true|try|typeof|undefined|var|void|while|yield',
    ),
  },
];
const cKeywords =
  'auto|break|case|char|const|continue|default|do|double|else|enum|extern|float|for|goto|if|inline|int|long|register|restrict|return|short|signed|sizeof|static|struct|switch|typedef|union|unsigned|void|volatile|while|NULL|true|false|bool';
const cppKeywords =
  'alignas|alignof|catch|class|constexpr|consteval|decltype|delete|explicit|friend|mutable|namespace|new|noexcept|nullptr|operator|override|private|protected|public|template|this|throw|try|typename|using|virtual';
const c: CodeSyntax = [
  comment,
  { type: 'keyword', pattern: /^[ \t]*#[ \t]*\w+/m },
  quoted,
  numeric,
  { type: 'keyword', pattern: wholeWord(cKeywords) },
];
const javaKeywords =
  'abstract|assert|boolean|break|byte|case|catch|char|class|const|continue|default|do|double|else|enum|extends|false|final|finally|float|for|goto|if|implements|import|instanceof|int|interface|long|native|new|null|package|private|protected|public|record|return|sealed|short|static|strictfp|super|switch|synchronized|this|throw|throws|transient|true|try|var|void|volatile|while|yield';
const java: CodeSyntax = [
  comment,
  { type: 'string', pattern: /"""[\s\S]*?(?:"""|$)/ },
  { type: 'string', pattern: new RegExp(lineQuoted) },
  { type: 'keyword', pattern: new RegExp(`@[${wordLetters}]+`, 'u') },
  {
    type: 'number',
    pattern: wholeWord(String.raw`(?:0[xb][\da-f_]+|\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?)[dfl]?`, 'i'),
  },
  { type: 'keyword', pattern: wholeWord(javaKeywords) },
];
const xml: CodeSyntax = [
  { type: 'comment', pattern: /<!--[\s\S]*?(?:-->|$)/ },
  { type: 'string', pattern: /<!\[CDATA\[[\s\S]*?(?:\]\]>|$)/ },
  { type: 'keyword', pattern: new RegExp(String.raw`<[?!\/]?[${wordLetters}:.\-]*|\??\/?>`, 'u') },
  // Quotes after a word character are apostrophes in text (`it's`), not attribute values.
  {
    type: 'string',
    pattern: new RegExp(
      String.raw`(?<![${wordLetters}])(?:"[^"\n]*(?:"|(?=\n)|$)|'[^'\n]*(?:'|(?=\n)|$))`,
      'u',
    ),
  },
  { type: 'key', pattern: wordBefore(':.', '=') },
];
const presets: Record<Exclude<CodeLanguage, 'text' | 'json'>, CodeSyntax> = {
  javascript: js,
  typescript: [
    {
      type: 'keyword',
      pattern: wholeWord(
        'abstract|any|as|boolean|declare|enum|implements|interface|keyof|never|number|private|protected|public|readonly|satisfies|string|type|unknown',
      ),
    },
    ...js,
  ],
  html: [
    { type: 'comment', pattern: /<!--[\s\S]*?(?:-->|$)/ },
    // A tag, its quoted attribute values included, is one token; quotes in text are not strings.
    // A tag not closed yet runs to the next tag or the end, so typing its `>` lines below reads
    // it again from its start (reading stays local, UIC-CODE-EDITOR-1.2).
    { type: 'keyword', pattern: /<\/?[\w:-]+(?:\s[^<>]*)?(?:\/?>|(?=<)|$)|<!DOCTYPE[^>]*>/i },
  ],
  css: [
    { type: 'comment', pattern: /\/\*[\s\S]*?(?:\*\/|$)/ },
    quoted,
    {
      type: 'number',
      pattern:
        /#[\da-f]{3,8}(?![\p{L}\p{M}\p{N}_])|(?<![\p{L}\p{M}\p{N}_])\d+(?:\.\d+)?(?:px|em|rem|vh|vw|s|ms|%)?/iu,
    },
    { type: 'keyword', pattern: new RegExp(String.raw`--?[${wordLetters}\-]+`, 'u') },
    { type: 'keyword', pattern: wordBefore('', ':') },
  ],
  sql: [
    { type: 'comment', pattern: /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/ },
    quoted,
    numeric,
    {
      type: 'keyword',
      pattern: wholeWord(
        'select|from|where|join|left|right|inner|outer|on|as|and|or|not|null|is|in|order|by|group|having|limit|offset|insert|into|values|update|set|delete|create|table|drop|alter|distinct|asc|desc|true|false|count|sum|avg',
        'i',
      ),
    },
  ],
  python: [
    { type: 'comment', pattern: /#[^\n]*/ },
    { type: 'string', pattern: /"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)/ },
    quoted,
    numeric,
    {
      type: 'keyword',
      pattern: wholeWord(
        'and|as|assert|async|await|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield',
      ),
    },
  ],
  java,
  c,
  cpp: [{ type: 'keyword', pattern: wholeWord(cppKeywords) }, ...c],
  yaml: [
    { type: 'comment', pattern: /(?:^|(?<=\s))#[^\n]*/ },
    { type: 'keyword', pattern: /^(?:---|\.\.\.)$/m },
    { type: 'key', pattern: /[^\s#:'"[\]{},-][^\n#:]*(?=:(?:\s|$))/ },
    // A quote after a word character is an apostrophe in a plain value (`it's`).
    { type: 'string', pattern: new RegExp(`(?<![${wordLetters}])(?:${lineQuoted})`, 'u') },
    numeric,
    { type: 'keyword', pattern: wholeWord('true|false|null|yes|no|on|off', 'i') },
    { type: 'keyword', pattern: /~/ },
  ],
  xml,
  shell: [
    { type: 'comment', pattern: /(?:^|(?<=\s))#[^\n]*/ },
    { type: 'string', pattern: /"(?:\\[\s\S]?|[^"\\])*(?:"|$)|'[^']*(?:'|$)/ },
    { type: 'literal', pattern: /\$(?:\{[^}\n]*\}|\w+|[?#$!@*-])/ },
    numeric,
    {
      type: 'keyword',
      pattern: wholeWord(
        'if|then|else|elif|fi|for|while|until|do|done|case|esac|in|function|return|exit|export|local|readonly|set|unset|echo|cd|source',
      ),
    },
    { type: 'punctuation', pattern: /&&|\|\||[|&;<>]/ },
  ],
  markdown: [
    { type: 'string', pattern: /```[\s\S]*?(?:```|$)|`[^`\n]*`/ },
    { type: 'keyword', pattern: /^#{1,6}\s[^\n]*|\*\*[^*\n]+\*\*|__[^_\n]+__/m },
    { type: 'link', pattern: /\[[^[\]\n]+\]\([^)\n]+\)/ },
  ],
};

/** Options of `createCodeTokenizer` for the presets. */
interface TokenizerOptions {
  /**
   * Whether rules are tried at the start of each word only: after no rule matches at a word
   * character, the rest of that word stays plain. True for presets, whose rules start at a word
   * boundary or match to the same word end from any start inside it.
   */
  wordStarts: boolean;
}

/** Lines longer than this stay plain, so a pasted minified file cannot stall highlighting. */
const maxHighlightedLine = 5000;

const wordRun = new RegExp(`[${wordLetters}]+`, 'uy');

/** The end of the word that starts at `offset` in `source`, or of the one character there. */
function wordEnd(source: string, offset: number): number {
  wordRun.lastIndex = offset;
  return wordRun.test(source) ? wordRun.lastIndex : offset + 1;
}

/** The end of the line at `offset` when it is too long to highlight, or null. */
function longLineEnd(source: string, offset: number): number | null {
  if (offset > 0 && source[offset - 1] !== '\n') return null;
  const newline = source.indexOf('\n', offset);
  const end = newline === -1 ? source.length : newline;
  return end - offset > maxHighlightedLine ? end : null;
}

/**
 * Reads one JSON token for highlighting: a line too long to highlight stays plain, as in the other
 * presets. White space ends after its last line break, so every line starts a token of its own.
 */
const readJsonStep: CodeScanStep = (source, offset) => {
  const skipTo = longLineEnd(source, offset);
  if (skipTo !== null) return { text: source.slice(offset, skipTo) };
  const token = readJsonToken(source, offset);
  const lineStart = token.type ? 0 : token.text.lastIndexOf('\n') + 1;
  return lineStart === 0 ? token : { text: token.text.slice(0, lineStart) };
};

/** Reads one token at an offset by the syntax rules, or a plain run where none matches. */
function createScanStep(syntax: CodeSyntax, { wordStarts }: TokenizerOptions): CodeScanStep {
  const rules = syntax.map((rule) => ({
    ...rule,
    pattern: new RegExp(rule.pattern.source, rule.pattern.flags.replaceAll(/[gy]/g, '') + 'y'),
  }));
  const matchAt = (source: string, offset: number) => {
    for (const rule of rules) {
      rule.pattern.lastIndex = offset;
      const text = rule.pattern.exec(source)?.[0];
      if (text) return { text, type: rule.type };
    }
    return null;
  };
  return (source, offset) => {
    const skipTo = longLineEnd(source, offset);
    const match = skipTo === null ? matchAt(source, offset) : null;
    if (match) return match;
    const end = skipTo ?? (wordStarts ? wordEnd(source, offset) : offset + 1);
    return { text: source.slice(offset, end) };
  };
}

/** The scan step behind each tokenizer that reads the source one token at a time. */
const scanSteps = new WeakMap<CodeTokenizer, CodeScanStep>();

/**
 * The step a tokenizer reads the source with, when it reads one token at a time from the text at
 * and just before an offset, so an editor can tokenize again only around an edit.
 */
export function findScanStep(tokenizer: CodeTokenizer | undefined): CodeScanStep | undefined {
  return tokenizer && scanSteps.get(tokenizer);
}

/**
 * The steps whose reading depends only on the text from just before an offset to just past its
 * token or to its line's end: the presets' and JSON's. After an edit, reading them again from the
 * line above it gives the same tokens as reading the whole source.
 */
const localSteps = new WeakSet<CodeScanStep>([readJsonStep]);

/** Whether tokenizing again around an edit gives what tokenizing the whole source gives. */
export function readsLocally(tokenizer: CodeTokenizer | undefined): boolean {
  const step = findScanStep(tokenizer);
  return step !== undefined && localSteps.has(step);
}

/** A tokenizer that reads with `step`, joining neighbouring plain runs. */
function tokenizerFromStep(step: CodeScanStep): CodeTokenizer {
  const tokenizer: CodeTokenizer = (source) =>
    tokensBetween(scanAll(step, source), 0, source.length);
  scanSteps.set(tokenizer, step);
  return tokenizer;
}

const tokenizeJson = tokenizerFromStep(readJsonStep);

/** Ordered syntax rules preserve every source character, including unmatched text. */
export function createCodeTokenizer(
  syntax: CodeSyntax,
  options: TokenizerOptions = { wordStarts: false },
): CodeTokenizer {
  return tokenizerFromStep(createScanStep(syntax, options));
}
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the presets table is keyed by CodeLanguage, so the built table has the same keys
const tokenizers = Object.fromEntries(
  Object.entries(presets).map(([language, syntax]) => {
    const step = createScanStep(syntax, { wordStarts: true });
    localSteps.add(step);
    return [language, tokenizerFromStep(step)];
  }),
) as Record<keyof typeof presets, CodeTokenizer>;

/**
 * The tokenizer for custom `syntax`, or else for a `language` preset; none for plain text. A
 * `CodeBlock` can take it as `tokenize` to highlight as the editor does.
 */
export function resolveCodeTokenizer({
  language = 'text',
  syntax,
}: {
  language?: CodeLanguage | undefined;
  syntax?: CodeSyntax | undefined;
}): CodeTokenizer | undefined {
  if (syntax) return createCodeTokenizer(syntax);
  if (language === 'json') return tokenizeJson;
  return language === 'text' ? undefined : tokenizers[language];
}
