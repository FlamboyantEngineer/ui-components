import { IntlMessageFormat, MissingValueError } from 'intl-messageformat';
import { createRecord } from '../utils/create-record.js';
import { getListFormat, getNumberFormat, getPluralRules } from '../utils/intl-format.js';
import { createLruCache } from '../utils/lru-cache.js';

/** Items a message reads as one locale-aware list: `a, b and c`, `a, b or c`, or `a, b, c`. */
export interface MessageList {
  items: readonly string[];
  type: 'and' | 'or' | 'unit';
}

/** A count of calendar units, worded in the message's language with the locale's digits: `7 days`. */
export interface MessageQuantity {
  amount: number;
  unit: 'day' | 'week' | 'month' | 'year';
}

const listTypes = { and: 'conjunction', or: 'disjunction', unit: 'unit' } as const;

/**
 * A value a message argument takes. Numbers format with the locale (`{count}`, `#` in a plural),
 * string arrays and `MessageList`s read as a locale-aware list, `MessageQuantity`s as a count of
 * units, and booleans pick a `select` branch
 * named `true` or `false`. An argument passed as `undefined` or `null` reads as empty text, picks a
 * `select`'s `other` branch and counts as zero in a plural or number; leaving the argument out
 * altogether is an error (see `formatMessage`).
 */
export type MessageValue =
  string | number | boolean | readonly string[] | MessageList | MessageQuantity | undefined;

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

type MessageElement = ReturnType<IntlMessageFormat['getAst']>[number];
type NumericElement = Extract<MessageElement, { type: 2 | 6 }>;

interface CompiledMessage {
  formatter: IntlMessageFormat;
  /** For each argument read as a number, the name its numeric elements read. */
  numericNames: ReadonlyMap<string, string>;
  /** The original names of arguments that also have a synthetic numeric name. */
  aliases: ReadonlyMap<string, string>;
}

const formats = createLruCache<string, CompiledMessage>(1024);

/** Gives numeric uses of a mixed argument their own name in the formatter's parsed message. */
function prepareArguments(formatter: IntlMessageFormat): Omit<CompiledMessage, 'formatter'> {
  const numericElements = new Map<string, NumericElement[]>();
  const otherNames = new Set<string>();
  const pending = [...formatter.getAst()];
  for (let element = pending.pop(); element; element = pending.pop()) {
    if (element.type === 2 || element.type === 6) {
      const uses = numericElements.get(element.value) ?? [];
      uses.push(element);
      numericElements.set(element.value, uses);
    } else if ('value' in element && element.type !== 0) {
      otherNames.add(element.value);
    }
    if ('options' in element)
      for (const option of Object.values(element.options)) pending.push(...option.value);
    if ('children' in element) pending.push(...element.children);
  }

  const numericNames = new Map<string, string>();
  const aliases = new Map<string, string>();
  let nextAlias = 0;
  for (const [name, uses] of numericElements) {
    let numericName = name;
    if (otherNames.has(name)) {
      do {
        numericName = `\u0000${String(nextAlias)}`;
        nextAlias += 1;
      } while (otherNames.has(numericName) || numericElements.has(numericName));
      for (const element of uses) element.value = numericName;
      aliases.set(numericName, name);
    }
    numericNames.set(name, numericName);
  }
  return { numericNames, aliases };
}

function getFormat(message: string, { language, locale }: MessageLocales): CompiledMessage {
  const key = `${language}\u0000${locale}\u0000${message}`;
  let format = formats.get(key);
  if (!format) {
    // Tags stay literal text: library messages hold no markup, and `<` may appear in text.
    const formatter = new IntlMessageFormat(message, locale, undefined, {
      ignoreTag: true,
      formatters: {
        getNumberFormat: (_locales, options) => getNumberFormat(locale, options),
        getDateTimeFormat: (_locales, options) => new Intl.DateTimeFormat(locale, options),
        // Plural categories belong to the message's language, not to the formatting locale.
        getPluralRules: (_locales, options) => getPluralRules(language, options),
      },
    });
    format = { formatter, ...prepareArguments(formatter) };
    formats.set(key, format);
  }
  return format;
}

function formatList(list: MessageList, language: string): string {
  return getListFormat(language, { type: listTypes[list.type] }).format(list.items);
}

function formatQuantity({ amount, unit }: MessageQuantity, locales: MessageLocales): string {
  const { numberingSystem } = getNumberFormat(locales.locale).resolvedOptions();
  return getNumberFormat(locales.language, {
    style: 'unit',
    unit,
    unitDisplay: 'long',
    numberingSystem,
  }).format(amount);
}

function toArgument(value: MessageValue | null, locales: MessageLocales): string | number {
  if (value === undefined || value === null) return '';
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'string' || typeof value === 'number') return value;
  if ('unit' in value) return formatQuantity(value, locales);
  if ('items' in value) return formatList(value, locales.language);
  return formatList({ items: value, type: 'and' }, locales.language);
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
  const { formatter, numericNames, aliases } = getFormat(message, locales);
  // Without a prototype, so only the caller's own entries are arguments: `{toString}` with no such
  // value fails, and an own `__proto__` value is stored rather than setting the prototype.
  const args = createRecord<string | number>();
  for (const [name, value] of Object.entries(values)) {
    if (aliases.has(name)) continue;
    const numericName = numericNames.get(name);
    const empty = value === undefined || value === null;
    const argument = toArgument(value, locales);
    if (numericName === name) {
      args[name] = empty ? 0 : argument;
      continue;
    }
    // A number in a plain `{count}` formats as the locale writes numbers, as it does in a plural.
    args[name] =
      typeof argument === 'number' ? getNumberFormat(locales.locale).format(argument) : argument;
    if (numericName !== undefined) args[numericName] = empty ? 0 : argument;
  }
  for (const [alias, name] of aliases) {
    if (Object.hasOwn(args, alias)) continue;
    // Report the caller's name if the formatter actually visits this argument.
    Object.defineProperty(args, alias, {
      get() {
        throw new MissingValueError(name, message);
      },
    });
  }
  return String(formatter.format(args));
}

/** For each text function of a strings interface, the message values its arguments become. */
type MessageArguments<S> = {
  [K in keyof S as S[K] extends string ? never : K]: S[K] extends (...args: infer A) => string
    ? (...args: A) => MessageValues
    : never;
};

/** A text module's messages: one ICU MessageFormat message for each of its text keys. */
export type ModuleMessages<S> = { readonly [K in keyof S]-?: string };

/**
 * A module of built-in text (`src/core/strings/`): its English messages, the default text, and the
 * message values each of its text functions reads its arguments as, typed by the text `S` it
 * declares. A component reads only the modules it names, so it bundles only their English.
 */
export interface StringModule<S> {
  readonly english: ModuleMessages<S>;
  readonly arguments: MessageArguments<S>;
  /** Carries the module's text type for `TextOfModules<[typeof commonStrings, typeof contentStrings]>`; never set. */
  readonly text?: S;
}

/** Declares a module of built-in text from its English and the message values its text functions read. */
export function defineStrings<S>(
  english: ModuleMessages<S>,
  args: MessageArguments<S>,
): StringModule<S> {
  return { english, arguments: args };
}

/** A kebab-case value as a `select` branch name, which cannot hold `-`: `in-progress` → `inProgress`. */
export function toSelectKey(value: string): string {
  return value.replaceAll(/-(\w)/g, (_, letter: string) => letter.toUpperCase());
}
