import { omitUndefined } from '../utils/omit-undefined.js';
import {
  DEFAULT_LOCALE,
  DEFAULT_MESSAGES_LOCALE,
  formatMessage,
  type MessageValues,
  type StringModule,
} from './message-format.js';
// oxlint-disable-next-line import/no-namespace -- types every export of the module, which is the point
import type * as modules from './strings/index.js';

type TextOf<M> = M extends StringModule<infer S> ? S : never;
type Intersection<U> = (U extends unknown ? (value: U) => void : never) extends (
  value: infer I,
) => void
  ? I
  : never;

/** Any text module, whatever text it declares. */
export type AnyStringModule = StringModule<unknown>;

/** The text of the given modules together: each module's keys, compiled. */
export type TextOfModules<M extends readonly AnyStringModule[]> = Intersection<TextOf<M[number]>>;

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

/**
 * A language file with the language its messages are written in (a BCP 47 tag), which picks their
 * plural forms and list words: the two travel together, so they can never disagree.
 */
export interface UiTranslation<M extends Partial<UiMessages> = Partial<UiMessages>> {
  language: string;
  messages: M;
}

/**
 * The messages that replace the built-in English, and the language of each. Keys it does not hold
 * keep their module's English.
 */
export interface MessageCatalog {
  messages: Readonly<Partial<Record<string, string>>>;
  messageLanguages: ReadonlyMap<string, string>;
}

/** A host's language file for `UiProvider`'s `translation`: its messages and their language. */
export function defineTranslation<M extends Partial<UiMessages>>(
  language: string,
  messages: M,
): UiTranslation<M> {
  return { language, messages };
}

type ToMessageValues = (...args: never[]) => MessageValues;

type Formatter = (...args: never[]) => string;

/** No replacement: every module renders its English. */
export const englishCatalog: MessageCatalog = { messages: {}, messageLanguages: new Map() };

/** Layers a partial translation and caller overrides over the inherited message catalog. */
export function mergeMessages(
  inherited: MessageCatalog,
  {
    translated,
    messages,
    language,
  }: {
    translated: Partial<UiMessages> | undefined;
    messages: Partial<UiMessages> | undefined;
    language: string;
  },
): MessageCatalog {
  if (!translated && !messages) return inherited;
  const replacements = { ...omitUndefined(translated ?? {}), ...omitUndefined(messages ?? {}) };
  const keys = Object.keys(replacements);
  if (keys.length === 0) return inherited;
  return {
    messages: { ...inherited.messages, ...replacements },
    messageLanguages: new Map([
      ...inherited.messageLanguages,
      ...keys.map((key) => [key, language] as const),
    ]),
  };
}

/**
 * The text a provider (or the defaults, outside every provider) supplies in one locale: modules
 * compile on first use, once each, and keep their compiled text for later reads.
 */
export interface TextSource {
  catalog: MessageCatalog;
  locale: string;
  /** Each module's compiled text. */
  modules: WeakMap<AnyStringModule, object>;
  /** The compiled text of modules read together, keyed by their ids. */
  groups: Map<string, object>;
}

const moduleIds = new WeakMap<AnyStringModule, number>();
let lastModuleId = 0;

/** A number for the module, given on its first read, which keys the groups it is read in. */
function idOf(module: AnyStringModule): number {
  let id = moduleIds.get(module);
  if (id === undefined) {
    lastModuleId += 1;
    id = lastModuleId;
    moduleIds.set(module, id);
  }
  return id;
}

/** Compiles one module's text in each message's language, with numbers in the reader's locale. */
function compileModule(module: AnyStringModule, { catalog, locale }: TextSource): object {
  const toValues = new Map(Object.entries<ToMessageValues>(module.arguments));
  const entries = Object.entries<string>(module.english).map(([key, english]) => {
    const message = catalog.messages[key] ?? english;
    const values = toValues.get(key);
    if (!values) return [key, message] as const;
    const language = catalog.messageLanguages.get(key) ?? DEFAULT_MESSAGES_LOCALE;
    const locales = { language, locale };
    const format: Formatter = (...args) => formatMessage(message, values(...args), locales);
    return [key, format] as const;
  });
  return Object.fromEntries<string | Formatter>(entries);
}

/** The compiled text of `modules` from `source`, the same object for the same modules. */
export function readText<M extends readonly AnyStringModule[]>(
  source: TextSource,
  modules: M,
): TextOfModules<M> {
  const [only] = modules;
  let text: object | undefined;
  if (modules.length === 1 && only) text = compileOne(source, only);
  else {
    const key = modules.map(idOf).join(',');
    text = source.groups.get(key);
    if (!text) {
      text = {};
      for (const module of modules) Object.assign(text, compileOne(source, module));
      source.groups.set(key, text);
    }
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the object holds every key of the modules, each a string or a formatter after compiling
  return text as TextOfModules<M>;
}

function compileOne(source: TextSource, module: AnyStringModule): object {
  let text = source.modules.get(module);
  if (!text) {
    text = compileModule(module, source);
    source.modules.set(module, text);
  }
  return text;
}

/** A source of text in `locale` from `catalog`, compiling nothing until a module is read. */
export function createTextSource(catalog: MessageCatalog, locale: string): TextSource {
  return { catalog, locale, modules: new WeakMap(), groups: new Map() };
}

const defaultSource = createTextSource(englishCatalog, DEFAULT_LOCALE);

/**
 * The built-in English text of `modules`, compiled on first use rather than when the library loads,
 * so importing a component does no string work until one renders outside every provider.
 */
export function getDefaultText<M extends readonly AnyStringModule[]>(
  ...modules: M
): TextOfModules<M> {
  return readText(defaultSource, modules);
}
