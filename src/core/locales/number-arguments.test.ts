import { IntlMessageFormat } from 'intl-messageformat';
import { describe, expect, it } from 'vitest';
import { collectArguments } from '../../../test/message-arguments.js';
import { entriesOf } from '../../../test/records.js';
import { formatMessage } from '../message-format.js';
// oxlint-disable-next-line import/no-namespace -- reads every export of the module, which is the point
import * as locales from './index.js';

describe('numbers in shipped messages', () => {
  it.each(Object.entries(locales))(
    'UIC-PROVIDER-3.4 %s writes every number argument in the reader locale digits',
    (language, { messages }) => {
      const latin = [];
      for (const [key, message] of entriesOf(messages)) {
        const ast = new IntlMessageFormat(message, language, undefined, {
          ignoreTag: true,
        }).getAst();
        const values = Object.fromEntries([...collectArguments(ast)].map((name) => [name, 12_345]));
        const text = formatMessage(message, values, { language, locale: 'ar-EG' });
        // 12_345 in Latin digits, with or without grouping; a message's own text may hold digits.
        if (/12\D?345/.test(text)) latin.push(`${key}: ${text}`);
      }
      expect(latin).toEqual([]);
    },
  );
});
