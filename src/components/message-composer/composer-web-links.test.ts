import { describe, expect, it } from 'vitest';
import { listMessageAddresses, readTokenAddress, withWebLinks } from './composer-web-links.js';

describe('Composer web links', () => {
  it('UIC-MESSAGE-COMPOSER-4.17 puts a reference token over each plain web address and keeps the text', () => {
    const text =
      'See www.example.com/a, `https://code.example.com` and [x](https://link.example.com).';
    expect(withWebLinks({ text, tokens: [] })).toEqual({
      text,
      tokens: [
        {
          start: 4,
          end: 21,
          kind: 'reference',
          id: 'www.example.com/a',
          label: 'www.example.com/a',
        },
      ],
    });
  });

  it('UIC-MESSAGE-COMPOSER-4.17 leaves fenced code, tags and addresses under a token alone', () => {
    const mention = {
      start: 0,
      end: 20,
      kind: 'mention',
      id: 'm',
      label: 'https://ex.example',
    } as const;
    const text =
      '@https://ex.example \n```\nhttps://fenced.example\n```\n<https://tag.example> https://last.example';
    const linked = withWebLinks({ text, tokens: [mention] });
    expect(linked.tokens.map((token) => token.id)).toEqual(['m', 'https://last.example']);
    const plain = { text: 'No address here', tokens: [] };
    expect(withWebLinks(plain)).toBe(plain);
  });

  it('UIC-MESSAGE-COMPOSER-4.18 lists the addresses of a draft once each, in order', () => {
    const text = 'https://b.example then www.a.example and https://b.example';
    expect(listMessageAddresses({ text, tokens: [] })).toEqual([
      'https://b.example',
      'www.a.example',
    ]);
    expect(readTokenAddress({ id: 'rec-1', label: 'https://a.example' })).toBeUndefined();
    expect(readTokenAddress({ id: 'Notes', label: 'Notes' })).toBeUndefined();
  });
});
