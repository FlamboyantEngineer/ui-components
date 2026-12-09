import { IntlMessageFormat } from 'intl-messageformat';
import { describe, expect, it } from 'vitest';
import { entriesOf } from '../../../test/records.js';
import enJson from './en.json' with { type: 'json' };
import esJson from './es.json' with { type: 'json' };
import frJson from './fr.json' with { type: 'json' };
// oxlint-disable-next-line import/no-namespace -- reads every export of the module, which is the point
import * as locales from './index.js';
import jaJson from './ja.json' with { type: 'json' };

type Element = ReturnType<IntlMessageFormat['getAst']>[number];

/** The argument names a message reads, in all of its branches. */
function collectArguments(elements: readonly Element[], names = new Set<string>()): Set<string> {
  for (const element of elements) {
    if ('value' in element && element.type !== 0) names.add(element.value);
    if ('options' in element) {
      for (const option of Object.values(element.options)) collectArguments(option.value, names);
    }
  }
  return names;
}

function readArguments(message: string, locale: string): string[] {
  const ast = new IntlMessageFormat(message, locale, undefined, { ignoreTag: true }).getAst();
  return [...collectArguments(ast)].sort();
}

describe('shipped language files', () => {
  const english = entriesOf(locales.en.messages);

  it('UIC-PROVIDER-3.5 ships modules that match their JSON files, named by their language', () => {
    expect({ ...locales }).toEqual({
      en: { language: 'en', messages: enJson },
      es: { language: 'es', messages: esJson },
      fr: { language: 'fr', messages: frJson },
      ja: { language: 'ja', messages: jaJson },
    });
  });

  it.each(Object.entries(locales))(
    'UIC-PROVIDER-3.5 %s has every English key, with messages that read the English arguments',
    (language, { messages }) => {
      expect(Object.keys(messages)).toEqual(english.map(([key]) => key));
      for (const [key, message] of english) {
        const translated = messages[key];
        const allowed = readArguments(message, 'en');
        const used = readArguments(translated, language);
        expect(
          used.filter((name) => !allowed.includes(name)),
          `${language}.${key} reads unknown arguments`,
        ).toEqual([]);
        expect(used.length > 0, `${language}.${key} drops all arguments`).toBe(allowed.length > 0);
      }
    },
  );
});
