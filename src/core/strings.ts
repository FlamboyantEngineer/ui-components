import { requireDefined } from '../utils/require-defined.js';
import { en } from './locales/index.js';
import {
  DEFAULT_LOCALE,
  DEFAULT_MESSAGES_LOCALE,
  formatMessage,
  type MessageValues,
  type StringModule,
} from './message-format.js';
// oxlint-disable-next-line import/no-namespace -- reads every export of the module, which is the point
import * as modules from './strings/index.js';

type TextOf<M> = M extends StringModule<infer S> ? S : never;
type Intersection<U> = (U extends unknown ? (value: U) => void : never) extends (
  value: infer I,
) => void
  ? I
  : never;

/**
 * Built-in text every component draws from, compiled from a language file for one locale. Text
 * without arguments is a string; text with arguments is a function of them. The entries are
 * declared in one module per area, which `src/core/strings/index.ts` lists.
 */
export type UiStrings = Intersection<TextOf<(typeof modules)[keyof typeof modules]>>;

/**
 * A language file: every built-in text as an ICU MessageFormat message, keyed like `UiStrings`. Text
 * without arguments is used as written.
 */
export type UiMessages = Record<keyof UiStrings, string>;

type ToMessageValues = (...args: never[]) => MessageValues;

type Formatter = (...args: never[]) => string;

const messageArguments: ReadonlyMap<string, ToMessageValues> = new Map(
  Object.values(modules).flatMap((module: StringModule<unknown>) =>
    Object.entries<ToMessageValues>(module.arguments),
  ),
);

/** Compiles text in each message's language, with numbers in the reader's locale. */
export function compileStrings(
  messages: UiMessages,
  locale: string,
  messageLanguages?: ReadonlyMap<string, string>,
): UiStrings {
  const byKey = new Map(Object.entries(messages));
  const formatters = [...messageArguments].map(([key, toValues]) => {
    const message = requireDefined(byKey.get(key));
    const language = messageLanguages?.get(key) ?? DEFAULT_MESSAGES_LOCALE;
    const locales = { language, locale };
    const format: Formatter = (...args) => formatMessage(message, toValues(...args), locales);
    return [key, format] as const;
  });
  const compiled = Object.fromEntries<string | Formatter>([...byKey, ...formatters]);
  // oxlint-disable-next-line quality/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- every message key is a string or a formatter after compiling, matching UiStrings
  return compiled as unknown as UiStrings;
}

let defaultStrings: UiStrings | undefined;

/**
 * The built-in English text, compiled on first use rather than when the library loads, so
 * importing a component does no string work until one renders outside every provider.
 */
export function getDefaultStrings(): UiStrings {
  defaultStrings ??= compileStrings(en, DEFAULT_LOCALE);
  return defaultStrings;
}
