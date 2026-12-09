import { IntlMessageFormat } from 'intl-messageformat';
import { getListFormat, getNumberFormat, getPluralRules } from '../utils/intl-format.js';
import { createLruCache } from '../utils/lru-cache.js';

/** Items a message reads as one locale-aware list: `a, b and c`, `a, b or c`, or `a, b, c`. */
export interface MessageList {
  items: readonly string[];
  type: 'and' | 'or' | 'unit';
}

const listTypes = { and: 'conjunction', or: 'disjunction', unit: 'unit' } as const;

/**
 * A value a message argument takes. Numbers format with the locale (`{count}`, `#` in a plural),
 * string arrays and `MessageList`s read as a locale-aware list, and booleans pick a `select` branch
 * named `true` or `false`. An argument passed as `undefined` or `null` reads as empty text, picks a
 * `select`'s `other` branch and counts as zero in a plural or number; leaving the argument out
 * altogether is an error (see `formatMessage`).
 */
export type MessageValue = string | number | boolean | readonly string[] | MessageList | undefined;

/** The named arguments of a message. */
export type MessageValues = Readonly<Record<string, MessageValue | null>>;

/**
 * The two locales a message formats with. `language` is the language the message is written in: it
 * picks plural categories and the words that join a list, so English text reads "21 more items"
 * whatever the reader's locale. `locale` formats the numbers inside it.
 */
export interface MessageLocales {
  language: string;
  locale: string;
}

const formats = createLruCache<string, IntlMessageFormat>(1024);

function getFormat(message: string, { language, locale }: MessageLocales): IntlMessageFormat {
  const key = `${language}\u0000${locale}\u0000${message}`;
  let format = formats.get(key);
  if (!format) {
    // Tags stay literal text: library messages hold no markup, and `<` may appear in text.
    format = new IntlMessageFormat(message, locale, undefined, {
      ignoreTag: true,
      formatters: {
        getNumberFormat: (_locales, options) => getNumberFormat(locale, options),
        getDateTimeFormat: (_locales, options) => new Intl.DateTimeFormat(locale, options),
        // Plural categories belong to the message's language, not to the formatting locale.
        getPluralRules: (_locales, options) => getPluralRules(language, options),
      },
    });
    formats.set(key, format);
  }
  return format;
}

function formatList(list: MessageList, language: string): string {
  return getListFormat(language, { type: listTypes[list.type] }).format(list.items);
}

function isMessageList(value: MessageValue): value is MessageList {
  return typeof value === 'object' && !Array.isArray(value);
}

type MessageElement = ReturnType<IntlMessageFormat['getAst']>[number];

/** The parser's element types that read their argument as a number: `number` and `plural`. */
const numericElementTypes = new Set<number>([2, 6]);

const numericArguments = new WeakMap<IntlMessageFormat, ReadonlySet<string>>();

/** The arguments a message reads as numbers, in a plural or a number format, at any depth. */
function findNumericArguments(format: IntlMessageFormat): ReadonlySet<string> {
  const known = numericArguments.get(format);
  if (known) return known;
  const names = new Set<string>();
  const pending: MessageElement[] = [...format.getAst()];
  for (let element = pending.pop(); element; element = pending.pop()) {
    if (numericElementTypes.has(element.type) && 'value' in element)
      names.add(String(element.value));
    if ('options' in element)
      for (const option of Object.values(element.options)) pending.push(...option.value);
    if ('children' in element) pending.push(...element.children);
  }
  numericArguments.set(format, names);
  return names;
}

function toArgument(value: MessageValue | null, language: string): string | number {
  if (value === undefined || value === null) return '';
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (isMessageList(value)) return formatList(value, language);
  return formatList({ items: value, type: 'and' }, language);
}

/** The locale text formats numbers in outside every provider. */
export const DEFAULT_LOCALE = 'en-US';

/** The language of the built-in text: English. */
export const DEFAULT_MESSAGES_LOCALE = 'en';

function toLocales(locale: string | MessageLocales): MessageLocales {
  return typeof locale === 'string' ? { language: locale, locale } : locale;
}

/**
 * Formats an ICU MessageFormat message, such as
 * `{count, plural, =0 {No files} one {# file} other {# files}}`. One locale string serves for both
 * the message's language (plural rules and list words) and its numbers; `MessageLocales` gives each
 * its own. Every argument the message names must be a key of `values`;
 * pass `undefined` or `null` for one without a value. Throws when the message is malformed or names
 * an argument `values` leaves out, so a misspelt argument or a stale translation fails loudly
 * instead of printing a gap.
 */
export function formatMessage(
  message: string,
  values: MessageValues = {},
  locale: string | MessageLocales = DEFAULT_LOCALE,
): string {
  const locales = toLocales(locale);
  // Without a prototype, so only the caller's own entries are arguments: `{toString}` with no such
  // value fails, and an own `__proto__` value is stored rather than setting the prototype.
  const format = getFormat(message, locales);
  const numeric = findNumericArguments(format);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.create(null) is an empty record with no inherited keys; entries are only read after they are set.
  const args = Object.create(null) as Record<string, string | number>;
  for (const [name, value] of Object.entries(values)) {
    // A missing count is zero, so a plural's `=0` branch reads it.
    const isMissingNumber = (value === undefined || value === null) && numeric.has(name);
    args[name] = isMissingNumber ? 0 : toArgument(value, locales.language);
  }
  return String(format.format(args));
}

/** For each text function of a strings interface, the message values its arguments become. */
type MessageArguments<S> = {
  [K in keyof S as S[K] extends string ? never : K]: S[K] extends (...args: infer A) => string
    ? (...args: A) => MessageValues
    : never;
};

/**
 * A module of built-in text (`src/core/strings/`): the message values each of its text functions
 * reads its arguments as, typed by the text `S` it declares.
 */
export interface StringModule<S> {
  readonly arguments: MessageArguments<S>;
  /** Carries the module's text type for `UiStrings`; never set. */
  readonly text?: S;
}

/** Declares a module of built-in text from the message values its text functions read. */
export function defineStrings<S>(args: MessageArguments<S>): StringModule<S> {
  return { arguments: args };
}

/** A kebab-case value as a `select` branch name, which cannot hold `-`: `in-progress` → `inProgress`. */
export function toSelectKey(value: string): string {
  return value.replaceAll(/-(\w)/g, (_, letter: string) => letter.toUpperCase());
}
