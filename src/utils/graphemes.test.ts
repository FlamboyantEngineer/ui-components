import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstGrapheme, graphemes } from './graphemes.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('user-perceived characters', () => {
  it('UIC-AVATAR-1.2 keeps an accent and an emoji sequence whole', () => {
    expect([...graphemes('e\u0301👩‍🚀z')]).toEqual(['e\u0301', '👩‍🚀', 'z']);
    expect(firstGrapheme('👩‍🚀z')).toBe('👩‍🚀');
    expect(firstGrapheme('')).toBe('');
  });

  it('UIC-AVATAR-1.2 falls back to code points without a segmenter', () => {
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });
    expect([...graphemes('🚀z')]).toEqual(['🚀', 'z']);
    expect(firstGrapheme('🚀z')).toBe('🚀');
  });
});
