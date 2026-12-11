import { describe, expect, it } from 'vitest';
import { en } from './locales/index.js';
import { DEFAULT_LOCALE } from './message-format.js';
import {
  createTextSource,
  englishCatalog,
  getDefaultText,
  mergeMessages,
  readText,
} from './strings.js';
import { chatSourcesStrings, commonStrings } from './strings/index.js';
// oxlint-disable-next-line import/no-namespace -- reads every export of the module, which is the point
import * as modules from './strings/index.js';

describe('default strings (UIC-PROVIDER-3.1)', () => {
  it('UIC-PROVIDER-3.1 compiles a module on first read and keeps its text', () => {
    const strings = getDefaultText(commonStrings);
    expect(strings.close).toBe('Close');
    expect(getDefaultText(commonStrings)).toBe(strings);
    expect(getDefaultText(commonStrings, chatSourcesStrings)).toBe(
      getDefaultText(commonStrings, chatSourcesStrings),
    );
  });

  it('UIC-PROVIDER-3.1 splits the English file by module, every key in exactly one', () => {
    const english = Object.values(modules).flatMap((module) => Object.entries(module.english));
    expect(english.map(([key]) => key).toSorted()).toEqual(Object.keys(en.messages).toSorted());
    expect(Object.fromEntries(english)).toEqual(en.messages);
  });

  it('UIC-PROVIDER-3.1 compiles only the modules a reader names', () => {
    const source = createTextSource(englishCatalog, DEFAULT_LOCALE);
    const text = readText(source, [chatSourcesStrings]);
    expect(text.chatSourcesLabel(2)).toBe('Sources (2)');
    expect(source.modules.has(chatSourcesStrings)).toBe(true);
    expect(source.modules.has(commonStrings)).toBe(false);
    // @ts-expect-error A key of another module is not in this module's text.
    expect(text.close).toBeUndefined();
  });

  it('UIC-PROVIDER-3.1 gathers the text of every module the strings index lists', () => {
    const source = createTextSource(englishCatalog, 'en-US');
    for (const module of Object.values(modules)) {
      const text: object = readText(source, [module]);
      for (const key of Object.keys(module.arguments)) {
        expect(typeof Object.getOwnPropertyDescriptor(text, key)?.value, key).toBe('function');
      }
    }
  });

  it('UIC-PROVIDER-3.3 renders a replacement in its own language, other keys in English', () => {
    const catalog = mergeMessages(englishCatalog, {
      translated: {
        close: 'Fermer',
        chatSourcesLabel: '{count, plural, one {# source} other {# sources}}',
      },
      messages: undefined,
      language: 'fr',
    });
    const text = readText(createTextSource(catalog, 'fr-FR'), [commonStrings, chatSourcesStrings]);
    expect(text.close).toBe('Fermer');
    expect(text.dismiss).toBe('Dismiss');
    expect(text.chatSourcesLabel(1)).toBe('1 source');
  });
});
