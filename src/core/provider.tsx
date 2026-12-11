'use client';

import {
  type AnchorHTMLAttributes,
  createContext,
  type Dispatch,
  type ReactElement,
  type ReactNode,
  type Ref,
  type SetStateAction,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { I18nProvider, RouterProvider, useLocale as useAriaLocale } from '../primitives/index.js';
import { omitUndefined } from '../utils/omit-undefined.js';
import { useIsClient } from '../utils/use-is-client.js';
import { useLatest } from '../utils/use-latest.js';
import { useShallowStable } from '../utils/use-shallow-stable.js';
import { readStoredItem, useDelayedWrite } from './delayed-write.js';
import type { GlyphComponent, GlyphMap, GlyphName } from './glyph-types.js';
import { composedDataSlot, mergeClassNames } from './hooks.js';
import {
  DEFAULT_LOCALE,
  DEFAULT_MESSAGES_LOCALE,
  formatMessage,
  type MessageLocales,
  type MessageValues,
} from './message-format.js';
import { OverlayPresenceScope } from './overlay-presence.js';
import { createMemoryStorage, type StoredRead, type UiStorage } from './storage.js';
import {
  type AnyStringModule,
  createTextSource,
  englishCatalog,
  getDefaultText,
  mergeMessages,
  type MessageCatalog,
  readText,
  type TextOfModules,
  type TextSource,
  type UiMessages,
  type UiTranslation,
} from './strings.js';

/** Props a link renderer receives. It must render an element that navigates to `href`. */
export interface UiLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  /** Where the link navigates. */
  href: string;
  /** The rendered anchor. */
  ref?: Ref<HTMLAnchorElement> | undefined;
}

/** Renders the links the library draws (breadcrumbs, list rows, tree items), e.g. through a router's Link. */
export type UiLinkRenderer = (props: UiLinkProps) => ReactElement;

/** Navigates client-side to a router href, with the options a link or item passed. */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- the host's own value, passed through unread.
export type UiNavigate = (href: string, routerOptions?: unknown) => void;

/** Maps a router href to the native href a link renders. */
export type UiHref = (href: string) => string;

/** Formats an ICU MessageFormat message in the provider's language and locale. */
export type UiFormatMessage = (message: string, values?: MessageValues) => string;

/**
 * The provider's settings. `glyphs` and `messages` are compared by their entries; the services
 * (`renderLink`, `navigate`, `useHref`, `storage`, `getNow`) are compared by identity, so define
 * them once, outside the component that renders the provider, or memoize them: a new function or
 * adapter on each render makes the components that use it render, and read storage, again.
 */
export interface UiProviderProps {
  /**
   * Replaces built-in glyphs by name. Unlisted glyphs keep their default (or the outer provider's).
   * Compared by its entries, so an object written inline costs nothing while they stay the same.
   */
  glyphs?: Partial<GlyphMap> | undefined;
  /**
   * A language file and its language (a shipped one such as `fr`, or `defineTranslation`): its
   * messages replace the outer provider's text, and its language picks their plural forms and list
   * words. Unlisted keys keep the outer provider's text and language. Compared by its language and
   * entries, so one written inline recompiles nothing while they stay the same.
   */
  translation?: UiTranslation | undefined;
  /**
   * Built-in text by key, as ICU MessageFormat messages, over the translation in effect and in its
   * language. Unlisted keys keep the translation's text. Compared by its entries, so an object
   * written inline recompiles nothing while they stay the same.
   */
  messages?: Partial<UiMessages> | undefined;
  /** BCP 47 locale for numbers in the text, and for formatting, collation and direction. */
  locale?: string | undefined;
  /** Renders library links. Defaults to a plain anchor. */
  renderLink?: UiLinkRenderer | undefined;
  /** Client-side navigation for links, menu items and tabs with an `href`. */
  navigate?: UiNavigate | undefined;
  /** Maps a router href to a native href for links. */
  useHref?: UiHref | undefined;
  /** Where components persist layout state. Defaults to an in-memory store. */
  storage?: UiStorage | undefined;
  /**
   * The clock components read now and today from. Defaults to the current time. Server renders and
   * hydration never read it, so their output matches (`useNow`).
   */
  getNow?: (() => Date) | undefined;
  /**
   * The IANA time zone days and times are read in, such as `Europe/Paris`. Defaults to the
   * browser's; server renders and hydration use UTC until it is given.
   */
  timeZone?: string | undefined;
  /** The components that use these services. */
  children?: ReactNode;
}

export interface GlyphProps {
  /** The imported icon component to draw. */
  icon: GlyphComponent;
  /** Usually the host component's slot class, e.g. `ui-button__icon`. */
  className?: string | undefined;
}

/**
 * How a persisted value is stored as text and read back. `parse` checks the shape it expects and
 * throws on anything else, so stale or corrupted data falls back to the initial value; build one
 * with `createJsonCodec`, or use `booleanCodec`, `numberCodec`, `keyCodec` or `keyListCodec`.
 */
export interface PersistentStateCodec<T> {
  parse(raw: string): T;
  stringify(value: T): string;
}

/** How `usePersistentState` stores its value. */
export interface PersistentStateOptions<T> {
  /** How the value is written to and read from the adapter, checking its shape as it is read. */
  codec: PersistentStateCodec<T>;
  /**
   * Milliseconds the adapter write waits after the last change, so a burst of changes, such as
   * typing, writes once. The state itself changes at once. Defaults to 0, writing each change.
   */
  writeDelay?: number | undefined;
  /**
   * Whether a value is empty, such as a cleared draft: an empty value is removed from the adapter
   * (`removeItem`) instead of written, so keys for values nobody needs do not pile up.
   */
  isEmpty?: ((value: T) => boolean) | undefined;
}

/** The value, its setter, and `flush`, which writes a delayed change to the adapter now. */
export type PersistentState<T> = [T, Dispatch<SetStateAction<T>>, () => void];

/** Client-side navigation for React Aria links, inherited by nested providers. */
interface UiRouter {
  navigate: UiNavigate;
  useHref?: UiHref | undefined;
}

/** Built-in text with inherited message languages, and the locales used for host text. */
interface UiText {
  catalog: MessageCatalog;
  locales: MessageLocales;
  /** Compiles each module's text in `locales.locale` on first read; null outside every provider. */
  source: TextSource | null;
}

/** The clock and time zone a provider supplies; unset values fall back to the device's. */
interface UiClock {
  getNow: () => Date;
  timeZone: string | undefined;
}

const renderAnchor: UiLinkRenderer = (props) => <a {...props} />;

/**
 * Loads `href` as a native link would. React Aria only calls it for a same-window, same-origin link
 * without modifier keys or `download`, and opens every other link natively itself.
 */
const navigateNatively: UiNavigate = (href) => window.location.assign(href);

const defaultText: UiText = {
  catalog: englishCatalog,
  locales: { language: DEFAULT_MESSAGES_LOCALE, locale: DEFAULT_LOCALE },
  source: null,
};

// One context per service that changes on its own, so a change to one (a new storage adapter, a
// clock) re-renders only the components reading it (UIC-PROVIDER-1.3).
const GlyphContext = createContext<Partial<GlyphMap>>({});
const TextContext = createContext<UiText>(defaultText);
const LinkContext = createContext<UiLinkRenderer>(renderAnchor);
const RouterContext = createContext<UiRouter>({ navigate: navigateNatively });
const StorageContext = createContext<UiStorage>(createMemoryStorage());
const ClockContext = createContext<UiClock>({ getNow: () => new Date(), timeZone: undefined });

const noOption = {};

/** An optional options object, or the one an earlier render passed while its entries are the same. */
function useShallowStableOption<T extends object>(option: T | undefined): T | undefined {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the stable value is the option itself, or an earlier option with the same entries
  const stable = useShallowStable<object>(option ?? noOption) as T;
  return option && stable;
}

/**
 * The text a provider supplies: each inherited message keeps its language, while replacements
 * use the current translation's language and all numbers use the reader's locale.
 */
function useProviderText(
  {
    translation,
    messages: messagesProp,
    locale,
  }: Pick<UiProviderProps, 'translation' | 'messages' | 'locale'>,
  parentText: UiText,
) {
  const translated = useShallowStableOption(translation?.messages);
  const messages = useShallowStableOption(messagesProp);
  // The locale React Aria uses below: this provider's, else the outer one's (a parent provider's,
  // a host's I18nProvider or the browser's), so the text formats as the components do.
  const outerLocale = useAriaLocale().locale;
  const resolvedLocale = locale ?? outerLocale;
  const language = translation?.language ?? parentText.locales.language;
  const inheritedCatalog = parentText.catalog;
  const catalog = useMemo(
    () => mergeMessages(inheritedCatalog, { translated, messages, language }),
    [inheritedCatalog, translated, messages, language],
  );
  const text = useMemo<UiText>(() => {
    const locales = { language, locale: resolvedLocale };
    if (catalog === inheritedCatalog && resolvedLocale === parentText.locales.locale) {
      if (language === parentText.locales.language) return parentText;
      return { catalog, locales, source: parentText.source };
    }
    return { catalog, locales, source: createTextSource(catalog, resolvedLocale) };
  }, [parentText, catalog, inheritedCatalog, resolvedLocale, language]);
  return { text, resolvedLocale };
}

/**
 * Supplies glyphs, text, locale, link rendering and storage to every component below it.
 * Components work without a provider, using Heroicons, English text and in-memory storage.
 * Nested providers merge over their parent. Changing any option re-renders the components below
 * that read it, without remounting them: the locale, router and service wrappers are always
 * present, and inherit the outer ones while their option is absent.
 */
export function UiProvider({
  glyphs: glyphsProp,
  translation,
  messages: messagesProp,
  locale,
  renderLink,
  navigate,
  useHref,
  storage,
  getNow,
  timeZone,
  children,
}: UiProviderProps) {
  const parentGlyphs = useContext(GlyphContext);
  const parentText = useContext(TextContext);
  const parentRouter = useContext(RouterContext);
  const parentClock = useContext(ClockContext);
  const parentRenderLink = useContext(LinkContext);
  const parentStorage = useContext(StorageContext);
  const glyphOverrides = useShallowStableOption(glyphsProp);
  const { text, resolvedLocale } = useProviderText(
    { translation, messages: messagesProp, locale },
    parentText,
  );
  const glyphs = useMemo(
    () => (glyphOverrides ? { ...parentGlyphs, ...omitUndefined(glyphOverrides) } : parentGlyphs),
    [glyphOverrides, parentGlyphs],
  );
  // Each field merges over the outer provider's, as every other option does.
  const router = useMemo(
    () =>
      navigate || useHref
        ? { navigate: navigate ?? parentRouter.navigate, useHref: useHref ?? parentRouter.useHref }
        : parentRouter,
    [navigate, useHref, parentRouter],
  );
  const clock = useMemo(
    () =>
      getNow || timeZone
        ? { getNow: getNow ?? parentClock.getNow, timeZone: timeZone ?? parentClock.timeZone }
        : parentClock,
    [getNow, timeZone, parentClock],
  );
  // The same wrappers whatever the options, so adding or removing one never remounts the children.
  return (
    <I18nProvider locale={resolvedLocale}>
      <RouterProvider
        navigate={router.navigate}
        {...(router.useHref ? { useHref: router.useHref } : {})}
      >
        <OverlayPresenceScope>
          <TextContext value={text}>
            <GlyphContext value={glyphs}>
              <LinkContext value={renderLink ?? parentRenderLink}>
                <RouterContext value={router}>
                  <StorageContext value={storage ?? parentStorage}>
                    <ClockContext value={clock}>{children}</ClockContext>
                  </StorageContext>
                </RouterContext>
              </LinkContext>
            </GlyphContext>
          </TextContext>
        </OverlayPresenceScope>
      </RouterProvider>
    </I18nProvider>
  );
}

/** Resolves a provider override, using the supplied default when the key is unlisted. */
export function useGlyph(name: GlyphName, fallback: GlyphComponent): GlyphComponent {
  return useContext(GlyphContext)[name] ?? fallback;
}

/**
 * The built-in text of the given modules (`src/core/strings/`) in the provider's language. A
 * component names the modules it reads, so it bundles only their English.
 */
export function useText<M extends readonly AnyStringModule[]>(...modules: M): TextOfModules<M> {
  const { source } = useContext(TextContext);
  return source ? readText(source, modules) : getDefaultText(...modules);
}

/**
 * Formats the host's own ICU MessageFormat messages in the provider's messages language and locale,
 * so its sentences follow the same plural rules, numbers and lists as the built-in text.
 */
export function useFormatMessage(): UiFormatMessage {
  const { language } = useContext(TextContext).locales;
  const locale = useLocale();
  return useCallback(
    (message, values) => formatMessage(message, values, { language, locale }),
    [language, locale],
  );
}

/**
 * The locale the components below format in: the provider's `locale`, else the outer one, and
 * outside every provider React Aria's (the browser's). A host formats its own dates and numbers in
 * it to match.
 */
export function useLocale(): string {
  const text = useContext(TextContext);
  const ariaLocale = useAriaLocale().locale;
  return text === defaultText ? ariaLocale : text.locales.locale;
}

/** The provider's clock and time zone, inherited from outer providers. */
export function useClock(): UiClock {
  return useContext(ClockContext);
}

/** The storage adapter for persisted layout state. */
export function useStorage(): UiStorage {
  return useContext(StorageContext);
}

/** Renders a link through the provider's link renderer. */
export function UiLink(props: UiLinkProps) {
  return useContext(LinkContext)(props);
}

/** Draws an imported icon as decoration (hidden from assistive technology). */
export function Glyph({ icon: Component, className }: GlyphProps) {
  return (
    <Component
      className={mergeClassNames('ui-glyph', className)}
      data-slot={composedDataSlot(className)}
      data-glyph={Component.glyphName}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/**
 * State persisted through the provider storage adapter under `key`. Without a key it is plain state.
 * Changing the key or adapter reads the new store. Unreadable values fall back to `initialValue`.
 * The server render and hydration show `initialValue`, then the stored value is read, so both agree.
 * With `writeDelay`, the adapter write follows the last change of a burst; `flush` writes it now.
 */
export function usePersistentState<T>(
  key: string | undefined,
  initialValue: T | (() => T),
  options: PersistentStateOptions<T>,
): PersistentState<T> {
  const { codec, writeDelay = 0, isEmpty } = options;
  const adapter = useStorage();
  // Neither the server render nor hydration reads the store, so both show the fallback; the render
  // after hydration reads it as an adapter change would.
  const isClient = useIsClient();
  const storage = key === undefined || !isClient ? undefined : adapter;
  // Plain state does not belong to an adapter; persisted state belongs to both adapter and key. The
  // stored text read comes along, so a later read can tell whether the store changed since.
  const read = (): StoredRead<T> => {
    const fallback = () =>
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a function initial value is the lazy initializer for T
      typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue;
    if (key === undefined || storage === undefined) return { value: fallback(), raw: null };
    const raw = readStoredItem(storage, key);
    if (raw === null) return { value: fallback(), raw };
    try {
      return { value: codec.parse(raw), raw };
    } catch {
      return { value: fallback(), raw };
    }
  };

  const [state, setState] = useState(() => ({ key, storage, ...read() }));
  let current = state;
  if (state.key !== key || state.storage !== storage) {
    current = { key, storage, ...read() };
    setState(current);
  }

  const latestRef = useLatest({ ...current, codec, writeDelay, isEmpty, read });
  const delayed = useDelayedWrite(current);
  // The last owner's pending change lands in its layout cleanup, after the new owner was read in
  // render. A new adapter over the same backing store then holds newer text than that read, so the
  // new owner reads again before paint and keeps what was written.
  useLayoutEffect(() => {
    const { key, storage, raw, read } = latestRef.current;
    if (key === undefined || storage === undefined || readStoredItem(storage, key) === raw) return;
    setState({ key, storage, ...read() });
  }, [key, storage, latestRef]);

  const setValue = useCallback<Dispatch<SetStateAction<T>>>(
    (action) => {
      const { key, storage, codec, value, writeDelay, isEmpty } = latestRef.current;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a function action is the updater for T
      const next = typeof action === 'function' ? (action as (previous: T) => T)(value) : action;
      latestRef.current.value = next;
      if (key !== undefined && storage !== undefined) {
        const encode = () => (isEmpty?.(next) ? null : codec.stringify(next));
        const write = { storage, key, encode };
        delayed.schedule(write, writeDelay);
      }
      setState({ key, storage, value: next, raw: latestRef.current.raw });
    },
    [latestRef, delayed],
  );

  return [current.value, setValue, delayed.flush];
}
