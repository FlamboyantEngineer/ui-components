import { createRef, type RefCallback } from 'react';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { mergeProps, mergeRefs } from './merge-props.js';

/** Props with an optional click handler, as a host may pass with the handler left out. */
interface ClickProps {
  onClick?: (value: string) => number;
}

interface ButtonOverride {
  type?: 'submit';
  id?: undefined;
  title?: string;
}

function button(override: { type: 'submit' } | { disabled: true }) {
  return mergeProps({ type: 'button' as const }, override);
}

describe('mergeProps', () => {
  it('UIC-COMPOSITION-2.1 types later overrides and preserves a value when an override is optional', () => {
    const defaults = { type: 'button', id: 'x' } as const;
    const override: ButtonOverride = {};
    const merged = mergeProps(defaults, override);
    expectTypeOf(merged.type).toEqualTypeOf<'button' | 'submit'>();
    expectTypeOf(merged.id).toEqualTypeOf<'x'>();
    expectTypeOf(merged.title).toEqualTypeOf<string | undefined>();
    expect(merged).toEqual(defaults);
    const submit = mergeProps(defaults, { type: 'submit' as const });
    expectTypeOf(submit.type).toEqualTypeOf<'submit'>();
    expect(submit).toEqual({ type: 'submit', id: 'x' });
  });

  it('UIC-COMPOSITION-2.1 merges each branch of a union and spreads nullable styles', () => {
    const submit = button({ type: 'submit' });
    expectTypeOf(submit.type).toEqualTypeOf<'button' | 'submit'>();
    expect(submit.type).toBe('submit');
    expect(button({ disabled: true }).type).toBe('button');
    const merged = mergeProps({ style: { width: 2 } }, { style: null });
    expectTypeOf(merged.style.width).toEqualTypeOf<number>();
    expect(merged.style).toEqual({ width: 2 });
  });

  it('UIC-COMPOSITION-2.1 types the combined props and last handler result', () => {
    const merged = mergeProps(
      { className: 'a', style: { width: 1, height: 2 }, onChange: (n: number) => n } as const,
      { className: 'b', style: { width: 'auto' }, onChange: (): boolean => true } as const,
    );
    expectTypeOf(merged.className).toEqualTypeOf<string>();
    expectTypeOf(merged.style.width).toEqualTypeOf<'auto'>();
    expectTypeOf(merged.style.height).toEqualTypeOf<2>();
    expectTypeOf(merged.onChange).parameters.toEqualTypeOf<[number]>();
    expectTypeOf(merged.onChange).returns.toEqualTypeOf<boolean>();
    expect(merged.onChange(42)).toBe(true);
  });

  it('UIC-COMPOSITION-2.2 types two object refs as a callback', () => {
    const first = createRef<HTMLElement>();
    const second = createRef<HTMLButtonElement>();
    const merged = mergeProps({ ref: first }, { ref: second });
    expectTypeOf(merged.ref).toEqualTypeOf<RefCallback<HTMLElement & HTMLButtonElement>>();
    const button = document.createElement('button');
    merged.ref(button);
    expect(first.current).toBe(button);
    expect(second.current).toBe(button);
  });

  it('UIC-COMPOSITION-2.1 chains handlers in order and keeps the last return value', () => {
    const calls: string[] = [];
    const unset: ClickProps = { onClick: undefined };
    const merged = mergeProps(
      { onClick: (value: string) => calls.push(`first ${value}`) },
      { onClick: (value: string) => calls.push(`second ${value}`) },
      unset,
    );
    expect(merged.onClick?.('click')).toBe(2);
    expect(calls).toEqual(['first click', 'second click']);
  });

  it('UIC-COMPOSITION-2.1 joins class names, merges styles and lets later values win', () => {
    const merged = mergeProps(
      { className: 'ui-overflow-list', style: { width: 10, height: 4 }, id: 'one', role: 'list' },
      { className: 'caller', style: { width: 20 }, id: 'two', role: undefined },
      { className: '', title: 'Fruit' },
    );
    expect(merged).toEqual({
      className: 'ui-overflow-list caller',
      style: { width: 20, height: 4 },
      id: 'two',
      role: 'list',
      title: 'Fruit',
    });
  });

  it('UIC-COMPOSITION-2.1 does not chain props that only look like handlers', () => {
    const first = vi.fn();
    const second = vi.fn();
    const merged = mergeProps({ once: first, onclick: first }, { once: second, onclick: second });
    expect(merged.once).toBe(second);
    expect(merged.onclick).toBe(second);
  });

  it('UIC-COMPOSITION-2.2 combines refs so every ref receives the element', () => {
    const objectRef = createRef<HTMLDivElement>();
    const callback = vi.fn();
    const merged = mergeProps({ ref: objectRef }, { ref: callback });
    const element = document.createElement('div');
    const cleanup = merged.ref(element);
    expect(objectRef.current).toBe(element);
    expect(callback).toHaveBeenCalledWith(element);
    if (typeof cleanup === 'function') cleanup();
    expect(objectRef.current).toBeNull();
    expect(callback).toHaveBeenLastCalledWith(null);
  });

  it('UIC-COMPOSITION-2.2 runs React 19 ref cleanups instead of passing null', () => {
    const cleanup = vi.fn();
    const callback = vi.fn(() => cleanup);
    const element = document.createElement('span');
    const release = mergeRefs<HTMLSpanElement>(callback, undefined, null)(element);
    expect(callback).toHaveBeenCalledTimes(1);
    if (typeof release === 'function') release();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledTimes(1);
  });
});
