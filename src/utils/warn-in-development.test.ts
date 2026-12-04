import { afterEach, describe, expect, it, vi } from 'vitest';
import { warnInDevelopment } from './warn-in-development.js';

describe('warnInDevelopment', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('UIC-RATING-FIELD-1.2 warns once per message outside production builds', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warnInDevelopment('First misuse.');
    warnInDevelopment('First misuse.');
    warnInDevelopment('Second misuse.');
    expect(warn.mock.calls).toEqual([
      ['[ui-components] First misuse.'],
      ['[ui-components] Second misuse.'],
    ]);
  });

  it('UIC-RATING-FIELD-1.2 stays silent in production builds', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warnInDevelopment('Silent misuse.');
    expect(warn).not.toHaveBeenCalled();
  });
});
