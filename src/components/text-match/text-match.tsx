'use client';

import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps } from '../../core/props.js';
import { useFormBoundary } from '../../utils/form-boundary.js';
import { useLatest } from '../../utils/use-latest.js';
import { findTermRanges, splitMatchTerms } from './match-ranges.js';

/** Registers a text with the nearest provider and returns the function that unregisters it. */
export type TextMatchRegister = (text: string) => () => void;

export interface TextMatchProviderProps {
  /** The query as typed. It is split into terms on whitespace, ignoring case and `/`, `_`, `-`. */
  query?: string | undefined;
  /** Match terms as words: never inside one, and as a word's start only from three characters. */
  matchWords?: boolean | undefined;
  /** Fold accented letters to their base letter, so `cafe` marks `café`. */
  ignoreAccents?: boolean | undefined;
  /**
   * Called with each text rendered by a `TextMatch` below; returns its cleanup. It may be a new
   * function on every render: the latest one registers, and a new function registers nothing again.
   */
  registerText?: TextMatchRegister | undefined;
  /**
   * Passes the enclosing provider's query and options through unchanged, ignoring its own, so a
   * wrapper that highlights only sometimes can stay mounted while it does not.
   */
  isInherited?: boolean | undefined;
  /** The content whose `TextMatch` labels highlight the query. */
  children?: ReactNode;
}

/** Every mark carries the caller's class and `data-*` attributes; an `id` would repeat, so none. */
export interface TextMatchProps extends Omit<BaseProps, 'id'> {
  /** The text to show. */
  children: string;
}

interface TextMatchContextValue {
  terms: readonly string[];
  matchWords: boolean;
  ignoreAccents: boolean;
  registerText: TextMatchRegister | undefined;
  /** The overlay body (or `null` for none) the marks stay in; `undefined` lets them into any. */
  boundary?: object | null | undefined;
}

const noTerms: readonly string[] = Object.freeze([]);

const noMatch: TextMatchContextValue = {
  terms: noTerms,
  matchWords: false,
  ignoreAccents: false,
  registerText: undefined,
};

const TextMatchContext = createContext(noMatch);

const hooks = createHooks('text-match');

/**
 * The caller's `registerText` as one function for as long as one is given, calling the latest: a
 * new function each render, such as an inline one that updates state, must not register every text
 * again, which would update that state again without end.
 */
function useStableRegister(registerText: TextMatchRegister | undefined) {
  const latest = useLatest(registerText);
  const hasRegister = registerText !== undefined;
  return useMemo<TextMatchRegister | undefined>(
    () => (hasRegister ? (text) => latest.current?.(text) ?? (() => {}) : undefined),
    [hasRegister, latest],
  );
}

/** Supplies the query up to `boundary`, or everywhere below without one. */
function TextMatchLevel({
  query = '',
  matchWords = false,
  ignoreAccents = false,
  registerText,
  isInherited = false,
  boundary,
  children,
}: TextMatchProviderProps & Pick<TextMatchContextValue, 'boundary'>) {
  const outer = useContext(TextMatchContext);
  const terms = useMemo(() => splitMatchTerms(query, { ignoreAccents }), [query, ignoreAccents]);
  const register = useStableRegister(registerText);
  const own = useMemo(
    () => ({ terms, matchWords, ignoreAccents, registerText: register, boundary }),
    [terms, matchWords, ignoreAccents, register, boundary],
  );
  return <TextMatchContext value={isInherited ? outer : own}>{children}</TextMatchContext>;
}

/** Supplies the query that every `TextMatch` below it highlights. Renders no element. */
export function TextMatchProvider(props: TextMatchProviderProps) {
  return <TextMatchLevel {...props} />;
}

/**
 * The query of a filtered collection, which marks its rows alone: the body of an overlay opened
 * from a row, which the filter does not reach, shows its text plain.
 */
export function FilterMatchProvider(props: TextMatchProviderProps) {
  return <TextMatchLevel {...props} boundary={useFormBoundary()} />;
}

/**
 * Shows a text with each occurrence of the nearest provider's terms wrapped in a `<mark>` that
 * names the term it matched in `data-term`. Without a provider, terms or a hit it returns the plain
 * text, with no element of its own.
 */
export function TextMatch({ children: text, className, ...rest }: TextMatchProps) {
  const level = useContext(TextMatchContext);
  const boundary = useFormBoundary();
  const isInReach = level.boundary === undefined || level.boundary === boundary;
  const { terms, matchWords, ignoreAccents, registerText } = isInReach ? level : noMatch;
  useEffect(() => registerText?.(text), [registerText, text]);

  if (terms.length === 0) return text;
  const ranges = findTermRanges(text, terms, { matchWords, ignoreAccents });
  if (ranges.length === 0) return text;

  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start > cursor) parts.push(text.slice(cursor, range.start));
    parts.push(
      <mark
        key={range.start}
        {...hooks.root({ className, props: rest, data: { term: range.term } })}
      >
        {text.slice(range.start, range.end)}
      </mark>,
    );
    cursor = range.end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

export { splitMatchTerms, textMatchesTerms } from './match-ranges.js';
