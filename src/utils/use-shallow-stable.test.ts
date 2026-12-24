import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useShallowStable } from './use-shallow-stable.js';

const onPress = () => undefined;

/** The options of a probe, whose fields come and go between renders. */
interface ProbeOptions {
  size?: string;
  tone?: string;
  other?: string;
  onPress?: () => void;
}

interface ProbeProps {
  value: ProbeOptions;
}

describe('useShallowStable', () => {
  it('keeps the first object while every field stays the same', () => {
    const { result, rerender } = renderHook<ProbeOptions, ProbeProps>(
      ({ value }) => useShallowStable(value),
      {
        initialProps: { value: { size: 'md', onPress } },
      },
    );
    const first = result.current;
    rerender({ value: { size: 'md', onPress } });
    expect(result.current).toBe(first);
    rerender({ value: { size: 'lg', onPress } });
    expect(result.current).toEqual({ size: 'lg', onPress });
    expect(result.current).not.toBe(first);
  });

  it('keeps an absent value absent, and starts again from the next object', () => {
    const { result, rerender } = renderHook<
      ProbeOptions | undefined,
      { value: ProbeOptions | undefined }
    >(({ value }) => useShallowStable(value), { initialProps: { value: undefined } });
    expect(result.current).toBeUndefined();
    rerender({ value: { size: 'md' } });
    const first = result.current;
    expect(first).toEqual({ size: 'md' });
    rerender({ value: { size: 'md' } });
    expect(result.current).toBe(first);
    rerender({ value: undefined });
    expect(result.current).toBeUndefined();
  });

  it('returns a new object when a field is added or removed', () => {
    const { result, rerender } = renderHook<ProbeOptions, ProbeProps>(
      ({ value }) => useShallowStable(value),
      {
        initialProps: { value: { size: 'md' } },
      },
    );
    const first = result.current;
    rerender({ value: { size: 'md', tone: undefined } });
    expect(result.current).not.toBe(first);
    const second = result.current;
    rerender({ value: { tone: undefined, other: undefined } });
    expect(result.current).not.toBe(second);
  });
});
