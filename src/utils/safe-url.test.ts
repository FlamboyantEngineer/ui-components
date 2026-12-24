import { describe, expect, it, vi } from 'vitest';
import {
  defaultUrlSchemes,
  dropScriptUrl,
  isExternalUrl,
  isSafeUrl,
  readExternalHost,
} from './safe-url.js';

describe('isSafeUrl', () => {
  it('UIC-MARKUP-2.1 accepts relative URLs and listed schemes, read as a browser reads them', () => {
    for (const url of [
      'https://example.com',
      'HTTP://example.com',
      'mailto:a@b.c',
      'tel:+15550100',
      '/docs',
      'docs/page?x=1',
      '#top',
      '?q=a:b',
      '//example.com',
      '',
    ]) {
      expect(isSafeUrl(url), url).toBe(true);
    }
    for (const url of [
      'javascript:alert(1)',
      ' JavaScript:alert(1)',
      'java\tscript:alert(1)',
      'java\nscript:alert(1)',
      '\u0000javascript:alert(1)',
      'vbscript:x',
      'data:text/html,x',
      'file:///etc',
    ]) {
      expect(isSafeUrl(url), url).toBe(false);
    }
    expect(isSafeUrl('data:image/png;base64,AA', ['data'])).toBe(true);
    expect(isSafeUrl('mailto:a@b.c', ['https'])).toBe(false);
    expect(defaultUrlSchemes).toEqual(['http', 'https', 'mailto', 'tel']);
  });

  it('UIC-MARKUP-2.1 reads an address no further than its scheme', () => {
    let read = 0;
    const picture = `data:image/png;base64,${'A'.repeat(1000)}`;
    vi.spyOn(String.prototype, Symbol.iterator).mockImplementation(function* (
      this: string,
    ): Generator<string, undefined> {
      for (let index = 0; index < this.length; index += 1) {
        read += 1;
        yield this.charAt(index);
      }
      return undefined;
    });
    const answers = [isSafeUrl(picture, ['data']), isSafeUrl(picture), isExternalUrl(picture)];
    const characters = read;
    vi.restoreAllMocks();
    expect(answers).toEqual([true, false, false]);
    expect(characters).toBeLessThan(20);
  });

  it('UIC-MARKUP-2.1 reads an address without a scheme as relative', () => {
    for (const url of [':x', '1a:x', '\u0000:', 'a b/c:d', 'é:x', '\u{1F600}:x', 'https']) {
      expect(isSafeUrl(url, []), url).toBe(true);
    }
    expect(isSafeUrl('a+b.c-1:x', [])).toBe(false);
    expect(isExternalUrl('\u{1F600}//site.example')).toBe(false);
  });

  it('UIC-LINK-1.1 drops only the addresses that run as script', () => {
    for (const url of [
      'javascript:alert(1)',
      ' java\nscript:alert(1)',
      '\u0000JavaScript:alert(1)',
      'VBScript:x',
    ]) {
      expect(dropScriptUrl(url), url).toBeUndefined();
    }
    for (const url of ['/safe', '#javascript:x', 'notes-app://open/1', 'https://example.com', '']) {
      expect(dropScriptUrl(url), url).toBe(url);
    }
    expect(dropScriptUrl(undefined)).toBeUndefined();
  });

  it('UIC-MARKUP-2.1 tells an address on another site as a browser reads it', () => {
    for (const url of [
      'https://site.example/a',
      ' HTTP://site.example/a',
      '//site.example/a',
      String.raw`/\site.example/a`,
      '/\t/site.example/a',
    ]) {
      expect(isExternalUrl(url), url).toBe(true);
      expect(readExternalHost(url), url).toBe('site.example');
    }
    for (const url of ['/a', 'a//b', '#a', '?q=//b', 'mailto:a@site.example', '']) {
      expect(isExternalUrl(url), url).toBe(false);
      expect(readExternalHost(url), url).toBeUndefined();
    }
  });
});
