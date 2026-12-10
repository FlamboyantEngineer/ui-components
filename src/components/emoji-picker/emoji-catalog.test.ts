import { describe, expect, it } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import {
  addRecentEmoji,
  applySkinTone,
  type CustomEmoji,
  type EmojiEntry,
  getEmojiKey,
  getEmojiLabel,
  type NativeEmoji,
  parseEmojiData,
  resolveEmojiKeys,
  skinTones,
  toEmojiSelection,
  toHexcode,
  withSkinTone,
} from './emoji-catalog.js';
import { loadEmojiData } from './emoji-locale.js';
import { searchEmoji } from './emoji-search.js';

const fixture = [
  'smileys',
  '😀||grinning face|grinning|happy,smile',
  'people',
  '👋|1|waving hand|wave|hello,bye',
  '🧑‍🤝‍🧑|2|people holding hands|people_holding_hands|couple',
  'symbols',
  '❤️||red heart|heart,red_heart|love',
].join('\n');

const party: CustomEmoji = { shortcode: 'party_parrot', src: '/parrot.gif', keywords: ['bird'] };

function natives(list: readonly NativeEmoji[]): EmojiEntry[] {
  return list.map((emoji) => ({ kind: 'native', emoji }));
}

const custom = (shortcode: string, label: string, keywords: string[] = []) =>
  ({
    kind: 'custom',
    emoji: { shortcode, src: `/${shortcode}.png`, label, keywords },
  }) as const;

describe('emoji catalog', () => {
  it('UIC-EMOJI-PICKER-4.1 parses categories, names, shortcodes, keywords and tone rules', () => {
    const [grinning, wave, pair, heart] = parseEmojiData(fixture);
    expect(grinning).toMatchObject({
      unicode: '😀',
      hexcode: '1F600',
      label: 'grinning face',
      category: 'smileys',
      shortcodes: ['grinning'],
      keywords: ['happy', 'smile'],
      skins: undefined,
    });
    expect(wave?.category).toBe('people');
    expect(wave?.skins).toEqual(['👋🏻', '👋🏼', '👋🏽', '👋🏾', '👋🏿']);
    expect(pair?.skins?.[4]).toBe('🧑🏿‍🤝‍🧑🏿');
    expect(heart).toMatchObject({ hexcode: '2764', category: 'symbols', keywords: ['love'] });
  });

  it('UIC-EMOJI-PICKER-4.1 loads the bundled standard set once, in category order', async () => {
    const first = loadEmojiData();
    expect(loadEmojiData()).toBe(first);
    const emoji = await first;
    expect(emoji.length).toBeGreaterThan(1800);
    const categories = [...new Set(emoji.map((item) => item.category))];
    expect(categories).toEqual([
      'smileys',
      'people',
      'nature',
      'food',
      'travel',
      'activities',
      'objects',
      'symbols',
      'flags',
    ]);
    expect(emoji.some((item) => item.label.startsWith('regional indicator'))).toBe(false);
    const wave = emoji.find((item) => item.shortcodes.includes('wave'));
    expect(wave?.skins).toHaveLength(5);
    const flag = emoji.find((item) => item.hexcode === '1F1FA-1F1F8');
    expect(flag?.label).toBe('flag: United States');
  });

  it('UIC-EMOJI-PICKER-4.2 ranks shortcode, label and keyword matches, custom emoji included', async () => {
    const entries = natives(await loadEmojiData());
    expect(
      getEmojiLabel(
        requireDefined(searchEmoji(entries, ':wave:', { limit: 5, locale: 'en-US' })[0]),
      ),
    ).toBe('waving hand');
    const grinning = searchEmoji(entries, 'grinning', { limit: 60, locale: 'en-US' });
    expect(getEmojiLabel(requireDefined(grinning[0]))).toContain('grinning');
    expect(searchEmoji(entries, 'zzzznotanemoji', { limit: 60, locale: 'en-US' })).toEqual([]);
    expect(searchEmoji(entries, '  ', { limit: 60, locale: 'en-US' })).toEqual([]);
    expect(searchEmoji(entries, 'heart', { limit: 3, locale: 'en-US' })).toHaveLength(3);

    const mixed = [...natives(parseEmojiData(fixture)), { kind: 'custom', emoji: party } as const];
    expect(searchEmoji(mixed, 'parrot', { limit: 10, locale: 'en-US' })).toEqual([
      { kind: 'custom', emoji: party },
    ]);
    expect(searchEmoji(mixed, 'bird', { limit: 10, locale: 'en-US' })).toHaveLength(1);
    expect(searchEmoji(mixed, 'HEART', { limit: 10, locale: 'en-US' }).map(getEmojiLabel)).toEqual([
      'red heart',
    ]);
  });

  it('UIC-EMOJI-PICKER-4.2 matches without accents and breaks ties in the reader language', () => {
    const entries = [
      custom('heart_red', 'corazón rojo', ['emoción']),
      custom('cup', 'café'),
      custom('fox', 'zorro', ['tie']),
      custom('oak', 'öak', ['tie']),
    ];
    const labels = (query: string, locale = 'en-US') =>
      searchEmoji(entries, query, { limit: 10, locale }).map(getEmojiLabel);
    expect(labels('corazon')).toEqual(['corazón rojo']);
    expect(labels('CORAZÓN')).toEqual(['corazón rojo']);
    expect(labels('cafe')).toEqual(['café']);
    // An accent typed apart, as a phone keyboard may send it.
    expect(labels('cafe\u0301')).toEqual(['café']);
    expect(labels('emocion')).toEqual(['corazón rojo']);
    // Two contains-matches of equal score: Swedish sorts ö after z, English beside o.
    expect(labels('tie', 'en-US')).toEqual(['öak', 'zorro']);
    expect(labels('tie', 'sv-SE')).toEqual(['zorro', 'öak']);
  });

  it('UIC-EMOJI-PICKER-4.2 finds an emoji typed or pasted as itself, in any skin tone', async () => {
    const entries = natives(await loadEmojiData());
    expect(
      getEmojiLabel(requireDefined(searchEmoji(entries, '😀', { limit: 60, locale: 'en-US' })[0])),
    ).toBe('grinning face');
    expect(
      getEmojiLabel(
        requireDefined(searchEmoji(entries, ' 👋🏽 ', { limit: 60, locale: 'en-US' })[0]),
      ),
    ).toBe('waving hand');
    expect(
      getEmojiLabel(requireDefined(searchEmoji(entries, '❤', { limit: 60, locale: 'en-US' })[0])),
    ).toBe('red heart');
    expect(
      getEmojiLabel(requireDefined(searchEmoji(entries, '❤️', { limit: 60, locale: 'en-US' })[0])),
    ).toBe('red heart');
  });

  it('UIC-EMOJI-PICKER-4.3 applies skin tones only to emoji that take one', () => {
    const items = parseEmojiData(fixture);
    const grinning = requireDefined(items[0]);
    const wave = requireDefined(items[1]);
    expect(skinTones).toEqual([
      'default',
      'light',
      'medium-light',
      'medium',
      'medium-dark',
      'dark',
    ]);
    expect(applySkinTone(wave, 'medium')).toBe('👋🏽');
    expect(applySkinTone(wave, 'default')).toBe('👋');
    expect(applySkinTone(grinning, 'dark')).toBe('😀');
    expect(withSkinTone('✋', 'light')).toBe('✋🏻');
    expect(withSkinTone('✋', 'default')).toBe('✋');
    expect(toEmojiSelection({ kind: 'native', emoji: wave }, 'dark')).toEqual({
      kind: 'native',
      emoji: wave,
      unicode: '👋🏿',
      hexcode: '1F44B-1F3FF',
      skinTone: 'dark',
    });
    expect(toEmojiSelection({ kind: 'native', emoji: grinning }, 'dark')).toMatchObject({
      unicode: '😀',
      skinTone: 'default',
    });
    expect(toEmojiSelection({ kind: 'custom', emoji: party }, 'dark')).toEqual({
      kind: 'custom',
      emoji: party,
    });
    expect(toHexcode('❤️')).toBe('2764');
  });

  it('UIC-EMOJI-PICKER-2.2 keys, resolves and orders recently used emoji', () => {
    const list = parseEmojiData(fixture);
    const wave = { kind: 'native', emoji: requireDefined(list[1]) } as const;
    expect(getEmojiKey(wave)).toBe('👋');
    expect(getEmojiKey({ kind: 'custom', emoji: party })).toBe(':party_parrot:');
    expect(
      resolveEmojiKeys(['👋🏽', ':party_parrot:', ':missing:', '🦄', '❤'], list, [party]),
    ).toEqual([wave, { kind: 'custom', emoji: party }, { kind: 'native', emoji: list[3] }]);
    expect(addRecentEmoji(['a', 'b', 'c'], 'b', 3)).toEqual(['b', 'a', 'c']);
    expect(addRecentEmoji(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
  });

  it('UIC-EMOJI-PICKER-2.2 counts repeats and other tones of the same emoji once', () => {
    const list = parseEmojiData(fixture);
    const wave = { kind: 'native', emoji: requireDefined(list[1]) } as const;
    const heart = { kind: 'native', emoji: requireDefined(list[3]) } as const;
    expect(resolveEmojiKeys(['👋', '👋🏽', '❤️', '❤', '👋'], list, [])).toEqual([wave, heart]);
    expect(resolveEmojiKeys([':party_parrot:', ':party_parrot:'], list, [party])).toEqual([
      { kind: 'custom', emoji: party },
    ]);
  });

  it('UIC-EMOJI-PICKER-1.4 keeps one recent key per emoji when one is chosen', () => {
    expect(addRecentEmoji(['👋🏽', '😀'], '👋', 24)).toEqual(['👋', '😀']);
    expect(addRecentEmoji(['😀', '😀', '❤'], '❤️', 24)).toEqual(['❤️', '😀']);
    expect(addRecentEmoji([':a:', ':a:', ':b:'], ':b:', 24)).toEqual([':b:', ':a:']);
  });

  it('UIC-EMOJI-PICKER-2.3 names a custom emoji by its label or shortcode', () => {
    expect(getEmojiLabel({ kind: 'custom', emoji: party })).toBe(':party_parrot:');
    expect(getEmojiLabel({ kind: 'custom', emoji: { ...party, label: 'Party parrot' } })).toBe(
      'Party parrot',
    );
  });

  it('UIC-EMOJI-PICKER-2.1 trims the colons of a long query in linear time', () => {
    const started = performance.now();
    expect(searchEmoji([], `a${':'.repeat(50_000)}a`, { limit: 5, locale: 'en-US' })).toEqual([]);
    expect(performance.now() - started).toBeLessThan(300);
  });
});
