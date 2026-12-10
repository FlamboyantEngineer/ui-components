import { act, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { parseEmojiData } from './emoji-catalog.js';
import { EmojiPicker } from './emoji-picker.js';

const fixture = parseEmojiData(
  ['smileys', '😀||grinning face|grinning|happy', 'food', '🍎||red apple|apple|fruit'].join('\n'),
);
const loadFixture = () => Promise.resolve(fixture);
const picker = () => <EmojiPicker loadEmoji={loadFixture} />;
const smileys = () => screen.findByRole('grid', { name: 'Smileys & Emotion' });

describe('EmojiPicker grid without a size', () => {
  it('UIC-EMOJI-PICKER-1.6 mounts and re-renders where nothing gives the grid a size, as in a test host', async () => {
    const { rerender } = render(picker());
    expect(await smileys()).toHaveAttribute('data-virtualized', 'true');
    rerender(picker());
    rerender(picker());
    expect(await smileys()).toBeInTheDocument();
  });

  it('UIC-EMOJI-PICKER-1.6 holds at a size of 0, as inside a hidden container, and draws its cells once sized', async () => {
    stubElementSize(0, 0);
    render(picker());
    const grid = await smileys();
    expect(within(grid).queryAllByRole('row')).toEqual([]);
    stubElementSize(304, 400);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(await within(grid).findByRole('row', { name: 'grinning face' })).toBeInTheDocument();
  });
});
