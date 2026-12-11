import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { elementOf, htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { countCommits } from '../../../test/render-counts.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage } from '../../core/storage.js';
import { Button } from '../button/button.js';
import { Dialog, DialogTrigger } from '../dialog/dialog.js';
import { type CustomEmoji, type NativeEmoji, parseEmojiData } from './emoji-catalog.js';
import { EmojiPicker, EmojiPickerTrigger } from './emoji-picker.js';
import { EmojiPickerBody } from './emoji-picker-body.js';
import { useActiveEmoji } from './emoji-picker-context.js';
import { EmojiPickerPreview, EmojiPickerSearch } from './emoji-picker-parts.js';
import { EmojiPickerSkinTones } from './skin-tone-picker.js';

const fixture = parseEmojiData(
  [
    'smileys',
    '😀||grinning face|grinning|happy,smile',
    '😂||face with tears of joy|joy|laugh',
    '🙂||slightly smiling face|slightly_smiling_face|smile',
    'people',
    '👋|1|waving hand|wave|hello,bye',
    '👍|1|thumbs up|thumbsup,+1|ok',
    'food',
    '🍎||red apple|apple|fruit',
    '🍌||banana|banana|fruit',
  ].join('\n'),
);
const loadFixture = () => Promise.resolve(fixture);
const parrot: CustomEmoji = { shortcode: 'party_parrot', src: '/parrot.gif', keywords: ['bird'] };
const otter: CustomEmoji = { shortcode: 'otter', src: '/otter.png', label: 'Happy otter' };

function cells(grid: HTMLElement): string[] {
  return within(grid)
    .getAllByRole('row')
    .map((row) => row.getAttribute('aria-label') ?? '');
}

async function renderPicker(props: Parameters<typeof EmojiPicker>[0] = {}) {
  const view = render(<EmojiPicker loadEmoji={loadFixture} {...props} />);
  await screen.findByRole('grid');
  return view;
}

beforeAll(() => {
  // jsdom has no Web Animations; React Aria reads running animations when the tab changes.
  if (typeof Element.prototype.getAnimations !== 'function') {
    Element.prototype.getAnimations = () => [];
  }
});

const failing = () => Promise.reject(new Error('offline'));

const throwing = (): Promise<readonly NativeEmoji[]> => {
  throw new Error('offline');
};

const filterEmoji = (emoji: NativeEmoji) => !emoji.keywords.includes('fruit');

function Active() {
  const active = useActiveEmoji();
  if (!active) return <output>none</output>;
  return (
    <output>
      {active.kind === 'native'
        ? `${active.unicode} ${active.emoji.label}`
        : active.emoji.shortcode}
    </output>
  );
}

function Host({ custom }: { custom: CustomEmoji[] }) {
  const [recent, setRecent] = useState<string[]>([]);
  return (
    <EmojiPicker
      loadEmoji={loadFixture}
      customEmoji={custom}
      recentEmoji={recent}
      onRecentEmojiChange={setRecent}
    />
  );
}

// The bundled sets are large modules, so loading them is slow on a busy machine.
describe('EmojiPicker', { timeout: 15_000 }, () => {
  // The grids are virtualized by default: a tall picker draws every emoji of a test's small sets.
  beforeEach(() => stubElementSize(304, 4000));

  it('UIC-EMOJI-PICKER-1.1 shows the loading state until the emoji load, and a failure', async () => {
    let resolve!: (emoji: readonly NativeEmoji[]) => void;
    const pending = new Promise<readonly NativeEmoji[]>((done) => {
      resolve = done;
    });
    const loadEmoji = () => pending;
    const { container, unmount } = render(<EmojiPicker loadEmoji={loadEmoji} />);
    const root = htmlElement(container.querySelector('.ui-emoji-picker'));
    expect(root).toHaveAttribute('data-loading', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expectHooksMatchSpec(container, 'EMOJI-PICKER', { slots: ['message', 'search'] });
    await act(async () => resolve(fixture));
    expect(root).not.toHaveAttribute('data-loading');
    expect(screen.getByRole('grid')).toBeInTheDocument();
    unmount();
    const view = render(<EmojiPicker loadEmoji={failing} />);
    expect(await screen.findByText('Emoji could not be loaded.')).toHaveClass(
      'ui-emoji-picker__message',
    );
    expect(view.container.querySelector('.ui-emoji-picker')).not.toHaveAttribute('data-loading');
  });

  it('UIC-EMOJI-PICKER-1.1 shows the failure for a loader that throws before it answers', async () => {
    render(<EmojiPicker loadEmoji={throwing} />);
    expect(await screen.findByText('Emoji could not be loaded.')).toHaveClass(
      'ui-emoji-picker__message',
    );
  });

  it('UIC-EMOJI-PICKER-1.1 loads once although the host passes a new loader on each render', async () => {
    const load = vi.fn(loadFixture);
    function Host() {
      const [recent, setRecent] = useState<string[]>([]);
      return (
        <EmojiPicker
          loadEmoji={() => load()}
          recentEmoji={recent}
          onRecentEmojiChange={setRecent}
        />
      );
    }
    const { container } = render(<Host />);
    const grid = await screen.findByRole('grid', { name: 'Smileys & Emotion' });
    await userEvent.click(within(grid).getByRole('row', { name: 'grinning face' }));
    expect(await screen.findByRole('tab', { name: 'Recently used' })).toBeInTheDocument();
    expect(container.querySelector('.ui-emoji-picker')).not.toHaveAttribute('data-loading');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('UIC-EMOJI-PICKER-2.2 keeps its own recent emoji in storage under persistKey', async () => {
    const storage = createMemoryStorage();
    const onRecentEmojiChange = vi.fn();
    const { unmount } = render(
      <UiProvider storage={storage}>
        <EmojiPicker
          loadEmoji={loadFixture}
          persistKey="reactions"
          onRecentEmojiChange={onRecentEmojiChange}
        />
      </UiProvider>,
    );
    const grid = await screen.findByRole('grid', { name: 'Smileys & Emotion' });
    await userEvent.click(within(grid).getByRole('row', { name: 'grinning face' }));
    expect(onRecentEmojiChange).toHaveBeenCalledWith(['😀']);
    expect(storage.getItem('reactions')).toBe('["😀"]');
    unmount();
    render(
      <UiProvider storage={storage}>
        <EmojiPicker loadEmoji={loadFixture} persistKey="reactions" />
      </UiProvider>,
    );
    expect(await screen.findByRole('tab', { name: 'Recently used' })).toBeInTheDocument();
  });

  it('UIC-EMOJI-PICKER-1.2 keeps the first category shown when custom and recent tabs arrive', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Host custom={[]} />);
    const grid = await screen.findByRole('grid', { name: 'Smileys & Emotion' });
    const grinning = within(grid).getByRole('row', { name: 'grinning face' });
    await user.click(grinning);
    expect(await screen.findByRole('tab', { name: 'Recently used' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Smileys & Emotion' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(grinning).toHaveFocus();
    rerender(<Host custom={[parrot]} />);
    expect(screen.getByRole('tab', { name: 'Custom' })).toBeInTheDocument();
    expect(screen.getByRole('grid', { name: 'Smileys & Emotion' })).toBe(grid);
    expect(grinning).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(within(grid).getByRole('row', { name: 'face with tears of joy' })).toHaveFocus();
  });

  it('UIC-EMOJI-PICKER-1.1 loads the bundled set by default', async () => {
    render(<EmojiPicker />);
    const grid = await screen.findByRole(
      'grid',
      { name: 'Smileys & Emotion' },
      { timeout: 10_000 },
    );
    expect(cells(grid)[0]).toBe('grinning face');
  });

  it('UIC-EMOJI-PICKER-1.2 shows recent, custom and standard category tabs in order', async () => {
    const { container } = await renderPicker({ recentEmoji: ['🍎'], customEmoji: [parrot] });
    const tabs = within(screen.getByRole('tablist', { name: 'Emoji categories' })).getAllByRole(
      'tab',
    );
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      '🕘Recently used',
      '✨Custom',
      '😀Smileys & Emotion',
      '👋People & Body',
      '🍔Food & Drink',
    ]);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(container.querySelector('.ui-emoji-picker__categories')).toHaveClass('ui-tabs');
    expect(cells(screen.getByRole('grid', { name: 'Recently used' }))).toEqual(['red apple']);
    await userEvent.click(htmlElement(tabs[3]));
    expect(cells(screen.getByRole('grid', { name: 'People & Body' }))).toEqual([
      'waving hand',
      'thumbs up',
    ]);
    expectHooksMatchSpec(container, 'EMOJI-PICKER', {
      slots: ['categories', 'section', 'label', 'grid', 'cell'],
    });
  });

  it('UIC-EMOJI-PICKER-1.3 draws named cells in the skin tone, by renderEmoji and as images', async () => {
    const { container, rerender } = await renderPicker({
      recentEmoji: ['👋', ':otter:'],
      customEmoji: [otter],
      defaultSkinTone: 'dark',
    });
    const grid = screen.getByRole('grid', { name: 'Recently used' });
    expect(grid).toHaveAttribute('data-layout', 'grid');
    expect(within(grid).getByRole('row', { name: 'waving hand' })).toHaveTextContent('👋🏿');
    const image = within(grid).getByRole('row', { name: 'Happy otter' }).querySelector('img');
    expect(image).toHaveClass('ui-emoji-picker__image');
    expect(image).toHaveAttribute('src', '/otter.png');
    expect(image).toHaveAttribute('alt', '');
    expectHooksMatchSpec(container, 'EMOJI-PICKER', { slots: ['image'] });

    rerender(
      <EmojiPicker
        loadEmoji={loadFixture}
        recentEmoji={['👋']}
        defaultSkinTone="dark"
        renderEmoji={(unicode) => <b data-glyph-text={unicode}>{unicode.length}</b>}
      />,
    );
    const drawn = screen.getByRole('row', { name: 'waving hand' }).querySelector('b');
    expect(drawn?.dataset.glyphText).toBe('👋🏿');
  });

  it('UIC-EMOJI-PICKER-1.3 loads custom images lazily and shows the shortcode once one fails', async () => {
    await renderPicker({ recentEmoji: [':otter:'], customEmoji: [otter] });
    const cell = within(screen.getByRole('grid', { name: 'Recently used' })).getByRole('row', {
      name: 'Happy otter',
    });
    const image = elementOf(cell.querySelector('img'), 'HTMLImageElement');
    expect(image).toHaveAttribute('loading', 'lazy');
    fireEvent.error(image);
    expect(cell.querySelector('img')).toBeNull();
    expect(cell).toHaveTextContent(':otter:');
  });

  it('UIC-EMOJI-PICKER-1.6 renders only the emoji in view of a virtualized grid and reaches the last', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(304);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(160);
    const user = userEvent.setup();
    const many: CustomEmoji[] = Array.from({ length: 400 }, (_, index) => ({
      shortcode: `sticker_${index}`,
      src: `/sticker-${index}.png`,
    }));
    const { container } = render(
      <EmojiPicker loadEmoji={loadFixture} customEmoji={many} virtualized />,
    );
    const grid = await screen.findByRole('grid', { name: 'Custom' });
    expect(grid).toHaveAttribute('data-virtualized', 'true');
    expect(container.querySelector('.ui-emoji-picker__section')).toHaveAttribute(
      'data-virtualized',
      'true',
    );
    expect(within(grid).getAllByRole('row').length).toBeLessThan(120);
    const first = within(grid).getByRole('row', { name: ':sticker_0:' });
    expect(first.parentElement?.style.position).toBe('absolute');
    await user.click(first);
    await user.keyboard('{End}');
    await waitFor(() =>
      expect(within(grid).getByRole('row', { name: ':sticker_399:' })).toHaveFocus(),
    );
    expectHooksMatchSpec(container, 'EMOJI-PICKER');
  });

  it('UIC-EMOJI-PICKER-1.3 moves through the grid from the keyboard without leaking keys', async () => {
    const outerKeys: string[] = [];
    render(
      <div onKeyDown={(event) => outerKeys.push(event.key)}>
        <EmojiPicker loadEmoji={loadFixture} />
      </div>,
    );
    const grid = await screen.findByRole('grid', { name: 'Smileys & Emotion' });
    await userEvent.click(within(grid).getByRole('row', { name: 'face with tears of joy' }));
    const row = (name: string) => within(grid).getByRole('row', { name });
    await userEvent.keyboard('{ArrowRight}');
    expect(row('slightly smiling face')).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(row('grinning face')).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}{End}');
    expect(row('slightly smiling face')).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}g');
    expect(row('grinning face')).toHaveFocus();
    expect(outerKeys).toEqual([]);
  });

  it('UIC-EMOJI-PICKER-1.4 reports the selection in the skin tone and the updated recent list', async () => {
    const onSelect = vi.fn();
    const onRecentEmojiChange = vi.fn();
    const recent = Array.from({ length: 24 }, (_, index) => `:custom_${index}:`);
    await renderPicker({ onSelect, onRecentEmojiChange, recentEmoji: recent, skinTone: 'medium' });
    await userEvent.click(screen.getByRole('tab', { name: 'People & Body' }));
    await userEvent.click(screen.getByRole('row', { name: 'waving hand' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith({
      kind: 'native',
      emoji: fixture[3],
      unicode: '👋🏽',
      hexcode: '1F44B-1F3FD',
      skinTone: 'medium',
    });
    expect(onRecentEmojiChange).toHaveBeenCalledWith(['👋', ...recent.slice(0, 23)]);

    await userEvent.click(screen.getByRole('tab', { name: 'Food & Drink' }));
    screen.getByRole('row', { name: 'banana' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({ unicode: '🍌', skinTone: 'default' }),
    );
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it('UIC-EMOJI-PICKER-1.4 leaves an overlay around a standalone picker open on a choice', async () => {
    const onSelect = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <Dialog isOpen onOpenChange={onOpenChange} title="Reactions">
        <EmojiPicker loadEmoji={loadFixture} onSelect={onSelect} />
      </Dialog>,
    );
    await screen.findByRole('grid');
    await userEvent.click(screen.getByRole('row', { name: 'grinning face' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Reactions' })).toBeInTheDocument();
  });

  it('UIC-EMOJI-PICKER-1.4 reports one recent key per emoji, whatever tone the list held', async () => {
    const onRecentEmojiChange = vi.fn();
    await renderPicker({ recentEmoji: ['👋🏽', '😀'], onRecentEmojiChange });
    const grid = screen.getByRole('grid', { name: 'Recently used' });
    await userEvent.click(within(grid).getByRole('row', { name: 'waving hand' }));
    expect(onRecentEmojiChange).toHaveBeenCalledWith(['👋', '😀']);
  });

  it('UIC-EMOJI-PICKER-2.2 shows an emoji named twice in the recent list once', async () => {
    await renderPicker({ recentEmoji: ['👋', '👋🏽', '😀', '😀'] });
    expect(cells(screen.getByRole('grid', { name: 'Recently used' }))).toEqual([
      'waving hand',
      'grinning face',
    ]);
  });

  it('UIC-EMOJI-PICKER-1.5 previews the hovered or focused emoji', async () => {
    const { container } = await renderPicker({ recentEmoji: [':otter:'], customEmoji: [otter] });
    const preview = htmlElement(container.querySelector('.ui-emoji-picker__preview'));
    expect(preview).toHaveAttribute('aria-hidden', 'true');
    expect(preview).toBeEmptyDOMElement();
    await userEvent.click(screen.getByRole('tab', { name: 'Smileys & Emotion' }));
    await userEvent.hover(screen.getByRole('row', { name: 'grinning face' }));
    expect(preview.querySelector('.ui-emoji-picker__preview-emoji')).toHaveTextContent('😀');
    expect(preview.querySelector('.ui-emoji-picker__preview-label')).toHaveTextContent(
      'grinning face',
    );
    await userEvent.click(screen.getByRole('row', { name: 'grinning face' }));
    await userEvent.keyboard('{ArrowRight}');
    expect(preview.querySelector('.ui-emoji-picker__preview-label')).toHaveTextContent(
      'face with tears of joy',
    );
    expectHooksMatchSpec(container, 'EMOJI-PICKER', {
      slots: ['footer', 'preview', 'preview-emoji', 'preview-label'],
    });
  });

  it('UIC-EMOJI-PICKER-1.5 redraws only the preview, not the grid, on hover', async () => {
    const many = parseEmojiData(
      [
        'smileys',
        ...Array.from(
          { length: 40 },
          (_, index) => `${String.fromCodePoint(0x1_f6_00 + index)}||face ${index}|face_${index}|`,
        ),
      ].join('\n'),
    );
    const renderEmoji = vi.fn((unicode: string) => unicode);
    render(<EmojiPicker loadEmoji={() => Promise.resolve(many)} renderEmoji={renderEmoji} />);
    const grid = await screen.findByRole('grid', { name: 'Smileys & Emotion' });
    const rows = within(grid).getAllByRole('row');
    expect(rows).toHaveLength(40);
    renderEmoji.mockClear();
    for (const row of rows.slice(0, 3)) await userEvent.hover(row);
    expect(screen.getByText('face 2')).toHaveClass('ui-emoji-picker__preview-label');
    expect(renderEmoji.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('UIC-EMOJI-PICKER-2.1 searches standard and custom emoji and reports the query', async () => {
    const onSearchChange = vi.fn();
    const { container } = await renderPicker({ customEmoji: [parrot], onSearchChange });
    const search = screen.getByRole('searchbox', { name: 'Search emoji' });
    expect(search).toHaveAttribute('placeholder', 'Search emoji');
    expect(search).toHaveClass('ui-emoji-picker__search-input');
    await userEvent.type(search, 'smil');
    expect(onSearchChange).toHaveBeenLastCalledWith('smil');
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    const results = screen.getByRole('grid', { name: 'Search results' });
    expect(cells(results)).toEqual(['slightly smiling face', 'grinning face']);

    await userEvent.clear(search);
    await userEvent.type(search, ':bird:');
    expect(cells(screen.getByRole('grid', { name: 'Search results' }))).toEqual([':party_parrot:']);
    await userEvent.clear(search);
    await userEvent.type(search, 'zzz');
    expect(container.querySelector('.ui-emoji-picker__message')).toHaveTextContent('No results');
    await userEvent.click(
      elementOf(container.querySelector('.ui-emoji-picker__search-clear'), 'Element'),
    );
    expect(search).toHaveValue('');
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expectHooksMatchSpec(container, 'EMOJI-PICKER', {
      slots: ['search', 'search-input', 'search-clear'],
    });
  });

  it('UIC-EMOJI-PICKER-2.1 leaves a composing Down in the search to the input method', async () => {
    await renderPicker({});
    const search = screen.getByRole('searchbox');
    await userEvent.type(search, 'fruit');
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing on a keydown
    fireEvent.keyDown(search, { key: 'ArrowDown', isComposing: true });
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set keyCode on a keydown
    fireEvent.keyDown(search, { key: 'ArrowDown', keyCode: 229 });
    expect(search).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('row', { name: 'banana' })).toHaveFocus();
  });

  it('UIC-EMOJI-PICKER-2.1 leaves a composing Enter in the search to the input method', async () => {
    const onSelect = vi.fn();
    const onRecentEmojiChange = vi.fn();
    await renderPicker({ onSelect, onRecentEmojiChange });
    const search = screen.getByRole('searchbox');
    for (const query of ['', 'fruit']) {
      await userEvent.clear(search);
      if (query) await userEvent.type(search, query);
      // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing on a keydown
      fireEvent.keyDown(search, { key: 'Enter', isComposing: true });
      // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set keyCode on a keydown
      fireEvent.keyDown(search, { key: 'Enter', keyCode: 229 });
    }
    expect(onSelect).not.toHaveBeenCalled();
    expect(onRecentEmojiChange).not.toHaveBeenCalled();
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ unicode: '🍌' }));
  });

  it('UIC-EMOJI-PICKER-2.1 moves down into the grid, chooses on Enter and clears on Escape', async () => {
    const onSelect = vi.fn();
    await renderPicker({ onSelect });
    const search = screen.getByRole('searchbox');
    await userEvent.type(search, 'fruit');
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('row', { name: 'banana' })).toHaveFocus();
    await userEvent.click(search);
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ unicode: '🍌' }));
    await userEvent.keyboard('{Escape}');
    expect(search).toHaveValue('');
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ unicode: '😀' }));
  });

  it('UIC-EMOJI-PICKER-2.1 chooses nothing on Enter while the emoji load or failed to', async () => {
    const onSelect = vi.fn();
    const onRecentEmojiChange = vi.fn();
    let finish!: (data: NativeEmoji[]) => void;
    const pending = () =>
      new Promise<NativeEmoji[]>((resolve) => {
        finish = resolve;
      });
    const props = { customEmoji: [parrot], onSelect, onRecentEmojiChange };
    const { unmount } = render(<EmojiPicker {...props} loadEmoji={pending} />);
    const search = screen.getByRole('searchbox');
    await userEvent.click(search);
    await userEvent.keyboard('{Enter}');
    await userEvent.type(search, 'parrot');
    await userEvent.keyboard('{Enter}{ArrowDown}');
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(onSelect).not.toHaveBeenCalled();
    expect(onRecentEmojiChange).not.toHaveBeenCalled();
    await act(async () => finish(fixture));
    await screen.findByRole('row', { name: ':party_parrot:' });
    await userEvent.click(search);
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledTimes(1);
    unmount();

    onSelect.mockClear();
    render(<EmojiPicker {...props} loadEmoji={() => Promise.reject(new Error('offline'))} />);
    expect(await screen.findByRole('status')).toHaveTextContent('Emoji could not be loaded.');
    await userEvent.click(screen.getByRole('searchbox'));
    await userEvent.keyboard('{Enter}');
    await userEvent.type(screen.getByRole('searchbox'), 'parrot');
    await userEvent.keyboard('{Enter}');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('UIC-EMOJI-PICKER-3.1 takes its open state from the owner and reports a choice closing it', async () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <EmojiPickerTrigger loadEmoji={loadFixture} isOpen onOpenChange={onOpenChange}>
        <Button>React</Button>
      </EmojiPickerTrigger>,
    );
    expect(await screen.findByRole('dialog', { name: 'Emoji picker' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('row', { name: 'grinning face' }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    rerender(
      <EmojiPickerTrigger loadEmoji={loadFixture} isOpen={false} onOpenChange={onOpenChange}>
        <Button>React</Button>
      </EmojiPickerTrigger>,
    );
    expect(screen.queryByRole('dialog', { name: 'Emoji picker' })).not.toBeInTheDocument();
    rerender(
      <EmojiPickerTrigger loadEmoji={loadFixture} isOpen isDisabled onOpenChange={onOpenChange}>
        <Button>React</Button>
      </EmojiPickerTrigger>,
    );
    expect(screen.queryByRole('dialog', { name: 'Emoji picker' })).not.toBeInTheDocument();
  });

  it('UIC-EMOJI-PICKER-2.1 UIC-EMOJI-PICKER-3.1 keeps a loading popover open on Enter', async () => {
    const onSelect = vi.fn();
    render(
      <EmojiPickerTrigger
        loadEmoji={() => new Promise<NativeEmoji[]>(() => {})}
        customEmoji={[parrot]}
        onSelect={onSelect}
      >
        <Button>React</Button>
      </EmojiPickerTrigger>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'React' }));
    await screen.findByRole('dialog', { name: 'Emoji picker' });
    await userEvent.keyboard('{Enter}');
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Emoji picker' })).toBeInTheDocument();
  });

  it('UIC-EMOJI-PICKER-2.1 moves down to the first emoji after the grid was moved through', async () => {
    await renderPicker();
    const grid = screen.getByRole('grid', { name: 'Smileys & Emotion' });
    await userEvent.click(within(grid).getByRole('row', { name: 'slightly smiling face' }));
    await userEvent.click(screen.getByRole('searchbox'));
    await userEvent.keyboard('{ArrowDown}');
    expect(within(grid).getByRole('row', { name: 'grinning face' })).toHaveFocus();
    await userEvent.type(screen.getByRole('searchbox'), 'smile');
    await userEvent.keyboard('{ArrowDown}');
    const results = screen.getByRole('grid', { name: 'Search results' });
    expect(within(results).getAllByRole('row')[0]).toHaveFocus();
    // Nothing to move to: focus stays in the field.
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });

  it('UIC-EMOJI-PICKER-1.6 UIC-EMOJI-PICKER-2.1 moves down to the first emoji of a virtualized grid scrolled past it', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(304);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(160);
    const user = userEvent.setup();
    const many: CustomEmoji[] = Array.from({ length: 400 }, (_, index) => ({
      shortcode: `sticker_${index}`,
      src: `/sticker-${index}.png`,
    }));
    render(<EmojiPicker loadEmoji={loadFixture} customEmoji={many} virtualized />);
    const grid = await screen.findByRole('grid', { name: 'Custom' });
    await user.click(within(grid).getByRole('row', { name: ':sticker_0:' }));
    await user.keyboard('{End}');
    await waitFor(() =>
      expect(within(grid).getByRole('row', { name: ':sticker_399:' })).toHaveFocus(),
    );
    // jsdom does not scroll by itself: scroll the grid to its end as a browser would.
    grid.scrollTop = 1500;
    fireEvent.scroll(grid);
    await waitFor(() =>
      expect(within(grid).queryByRole('row', { name: ':sticker_0:' })).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole('searchbox'));
    await user.keyboard('{ArrowDown}');
    await waitFor(() =>
      expect(within(grid).getByRole('row', { name: ':sticker_0:' })).toHaveFocus(),
    );
  });

  it('UIC-EMOJI-PICKER-2.2 UIC-EMOJI-PICKER-2.3 fills the recent and custom tabs from data', async () => {
    await renderPicker({
      recentEmoji: ['👍🏾', ':missing:', ':party_parrot:'],
      customEmoji: [parrot, otter],
    });
    expect(cells(screen.getByRole('grid', { name: 'Recently used' }))).toEqual([
      'thumbs up',
      ':party_parrot:',
    ]);
    await userEvent.click(screen.getByRole('tab', { name: 'Custom' }));
    expect(cells(screen.getByRole('grid', { name: 'Custom' }))).toEqual([
      ':party_parrot:',
      'Happy otter',
    ]);
  });

  it.each([[true], [false]])(
    'UIC-EMOJI-PICKER-2.4 redraws only the cells drawn now for a new skin tone (virtualized %s)',
    async (virtualized) => {
      const user = userEvent.setup();
      render(<EmojiPicker loadEmoji={loadFixture} virtualized={virtualized} />);
      const cells = await screen.findAllByRole('gridcell');
      const counts = await countCommits(() =>
        user.click(screen.getByRole('radio', { name: 'Dark' })),
      );
      // React Aria keeps the grid's collection: no cell is built again, each drawn emoji redraws.
      expect(counts.drawn.GridListItem).toBeUndefined();
      expect(counts.drawn.EmojiCellContent).toBe(cells.length);
    },
  );

  it('UIC-EMOJI-PICKER-2.4 chooses a skin tone, controlled or not, and can hide the choice', async () => {
    const onSkinToneChange = vi.fn();
    const { container, rerender } = await renderPicker({
      recentEmoji: ['👋'],
      onSkinToneChange,
    });
    const group = screen.getByRole('radiogroup', { name: 'Skin tone' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('aria-label'))).toEqual([
      'Default',
      'Light',
      'Medium-light',
      'Medium',
      'Medium-dark',
      'Dark',
    ]);
    expect(radios[0]).toBeChecked();
    expect(group.querySelectorAll('.ui-emoji-picker__skin-tone')[2]).toHaveTextContent('✋🏼');
    await userEvent.click(htmlElement(radios[1]));
    expect(onSkinToneChange).toHaveBeenCalledWith('light');
    expect(screen.getByRole('row', { name: 'waving hand' })).toHaveTextContent('👋🏻');
    expectHooksMatchSpec(container, 'EMOJI-PICKER', { slots: ['skin-tones', 'skin-tone'] });

    rerender(<EmojiPicker loadEmoji={loadFixture} recentEmoji={['👋']} skinTone="medium-dark" />);
    expect(screen.getByRole('row', { name: 'waving hand' })).toHaveTextContent('👋🏾');
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(screen.getByRole('row', { name: 'waving hand' })).toHaveTextContent('👋🏾');

    rerender(<EmojiPicker loadEmoji={loadFixture} hideSkinTones />);
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('UIC-EMOJI-PICKER-3.1 opens in a popover, closes on a choice, Escape or an outside press', async () => {
    const onSelect = vi.fn();
    render(
      <>
        <EmojiPickerTrigger loadEmoji={loadFixture} onSelect={onSelect} data-testid="picker">
          <Button>React</Button>
        </EmojiPickerTrigger>
        <button type="button">Outside</button>
      </>,
    );
    const button = screen.getByRole('button', { name: 'React' });
    await userEvent.click(button);
    const dialog = await screen.findByRole('dialog', { name: 'Emoji picker' });
    expect(dialog).toHaveAttribute('data-testid', 'picker');
    const popover = dialog.closest<HTMLElement>('.ui-emoji-picker__popover');
    expect(popover).toHaveAttribute('data-layer', 'dropdown');
    expect(popover?.style.zIndex).toBe('130');
    await screen.findByRole('grid');
    expect(screen.getByRole('searchbox')).toHaveFocus();
    expectHooksMatchSpec(document.body, 'EMOJI-PICKER', { slots: ['popover'] });

    await userEvent.click(screen.getByRole('row', { name: 'grinning face' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(button).toHaveFocus());

    await userEvent.keyboard('{Enter}');
    await screen.findByRole('grid');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(button).toHaveFocus());

    await userEvent.click(button);
    await screen.findByRole('grid');
    await userEvent.click(screen.getByRole('button', { name: 'Outside', hidden: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('UIC-EMOJI-PICKER-3.2 is a dialog named by its label and focuses search on request', async () => {
    const { rerender } = await renderPicker();
    expect(screen.getByRole('dialog', { name: 'Emoji picker' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).not.toHaveFocus();
    rerender(
      <UiProvider messages={{ emojiPicker: 'Emoji' }}>
        <EmojiPicker loadEmoji={loadFixture} />
      </UiProvider>,
    );
    expect(screen.getByRole('dialog', { name: 'Emoji' })).toBeInTheDocument();
    rerender(<EmojiPicker loadEmoji={loadFixture} aria-label="Add reaction" autoFocus />);
    expect(screen.getByRole('dialog', { name: 'Add reaction' })).toBeInTheDocument();
    rerender(
      <>
        <h2 id="picker-title">React to the message</h2>
        <p id="picker-help">Pick one emoji.</p>
        <EmojiPicker
          loadEmoji={loadFixture}
          aria-labelledby="picker-title"
          aria-describedby="picker-help"
        />
      </>,
    );
    const dialog = screen.getByRole('dialog', { name: 'React to the message' });
    expect(dialog).toHaveAccessibleDescription('Pick one emoji.');
  });

  it('UIC-EMOJI-PICKER-3.2 focuses the search field on mount with autoFocus', async () => {
    await renderPicker({ autoFocus: true });
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });

  it('UIC-EMOJI-PICKER-3.3 appends the caller class and forwards id and data attributes', async () => {
    const { container } = await renderPicker({
      className: 'caller',
      id: 'picker-1',
      'data-testid': 'probe',
    });
    const root = htmlElement(container.querySelector('.ui-emoji-picker'));
    expect(root).toHaveClass('ui-emoji-picker', 'caller');
    expect(root).toHaveAttribute('id', 'picker-1');
    expect(root).toHaveAttribute('data-testid', 'probe');
    expectHooksMatchSpec(container, 'EMOJI-PICKER');
  });

  it('UIC-EMOJI-PICKER-4.4 loads the bundled set in the language of the provider locale', async () => {
    render(
      <UiProvider locale="fr-FR">
        <EmojiPicker />
      </UiProvider>,
    );
    const grid = await screen.findByRole(
      'grid',
      { name: 'Smileys & Emotion' },
      { timeout: 10_000 },
    );
    expect(cells(grid)[0]).toBe('visage rieur');
    await userEvent.type(screen.getByRole('searchbox'), 'pomme');
    expect(cells(screen.getByRole('grid', { name: 'Search results' }))).toContain('pomme rouge');
  });

  it('UIC-EMOJI-PICKER-5.3 offers the chosen categories in the chosen order', async () => {
    await renderPicker({ categories: ['food', 'smileys'], recentEmoji: ['👋', '🍎'] });
    const tabs = within(screen.getByRole('tablist')).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      '🕘Recently used',
      '🍔Food & Drink',
      '😀Smileys & Emotion',
    ]);
    expect(cells(screen.getByRole('grid', { name: 'Recently used' }))).toEqual(['red apple']);
    await userEvent.type(screen.getByRole('searchbox'), 'wave');
    expect(screen.getByRole('status')).toHaveTextContent('No results');
  });

  it('UIC-EMOJI-PICKER-5.4 leaves filtered emoji out of the categories, search and recent emoji', async () => {
    await renderPicker({ filterEmoji, recentEmoji: ['🍎', '😀'], customEmoji: [parrot] });
    expect(cells(screen.getByRole('grid', { name: 'Recently used' }))).toEqual(['grinning face']);
    expect(screen.queryByRole('tab', { name: 'Food & Drink' })).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox'), 'a');
    const results = cells(screen.getByRole('grid', { name: 'Search results' }));
    expect(results).toContain(':party_parrot:');
    expect(results).not.toContain('banana');
  });

  it('UIC-EMOJI-PICKER-6.1 lays out the parts the caller composes', async () => {
    const onSelect = vi.fn();
    const { container } = render(
      <EmojiPicker loadEmoji={loadFixture} onSelect={onSelect} recentEmoji={['🍎']}>
        <EmojiPickerSkinTones className="tones" data-part="tones" />
        <EmojiPickerBody className="body" id="body-1" />
        <EmojiPickerSearch className="search" data-part="search" />
        <EmojiPickerPreview className="preview" data-part="preview" />
      </EmojiPicker>,
    );
    await screen.findByRole('grid');
    const root = htmlElement(container.querySelector('.ui-emoji-picker'));
    const parts = Array.from(root.querySelectorAll(':scope > [class*="ui-emoji-picker__"]'));
    expect(parts[0]).toHaveClass('ui-emoji-picker__skin-tones', 'tones');
    expect(parts[0]).toHaveAttribute('data-part', 'tones');
    expect(parts[1]).toHaveClass('ui-emoji-picker__categories', 'body');
    expect(parts[1]).toHaveAttribute('id', 'body-1');
    expect(parts[2]).toHaveClass('ui-emoji-picker__search', 'search');
    expect(parts[3]).toHaveClass('ui-emoji-picker__preview', 'preview');
    expect(root.querySelector('.ui-emoji-picker__footer')).toBeNull();
    expectHooksMatchSpec(container, 'EMOJI-PICKER', {
      slots: ['skin-tones', 'categories', 'search', 'preview'],
      callerAttributes: ['data-part'],
    });

    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    await userEvent.type(screen.getByRole('searchbox'), 'a');
    expect(container.querySelector('.ui-emoji-picker__section')).toHaveClass('body');
    const rows = within(screen.getByRole('grid', { name: 'Search results' })).getAllByRole('row');
    expect(rows.length).toBeGreaterThan(1);
    await userEvent.keyboard('{ArrowDown}');
    expect(rows[0]).toHaveFocus();
    await userEvent.click(screen.getByRole('searchbox'));
    await userEvent.keyboard('{Backspace}ban{Enter}');
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ unicode: '🍌' }));
  });

  it('UIC-EMOJI-PICKER-6.1 puts the caller class on the message part while loading', () => {
    const { container } = render(
      <EmojiPicker loadEmoji={() => new Promise<readonly NativeEmoji[]>(() => {})}>
        <EmojiPickerBody className="body" />
      </EmojiPicker>,
    );
    expect(container.querySelector('.ui-emoji-picker__message')).toHaveClass('body');
    expect(() => render(<EmojiPickerSearch />)).toThrow('inside an EmojiPicker');
  });

  it('UIC-EMOJI-PICKER-6.2 reports the active emoji to a part of the caller', async () => {
    render(
      <EmojiPicker loadEmoji={loadFixture} recentEmoji={['👋']} skinTone="dark">
        <EmojiPickerBody />
        <Active />
      </EmojiPicker>,
    );
    await screen.findByRole('grid');
    expect(screen.getByText('none')).toBeInTheDocument();
    await userEvent.hover(screen.getByRole('row', { name: 'waving hand' }));
    expect(screen.getByText('👋🏿 waving hand')).toBeInTheDocument();
  });
});

describe('EmojiPicker shown inline', () => {
  it('UIC-EMOJI-PICKER-3.2 leaves focus where it was when it mounts and hydrates', async () => {
    const { hydrateRoot } = await import('react-dom/client');
    const { renderToString } = await import('react-dom/server');
    const page = (
      <UiProvider>
        <input aria-label="Message" />
        <EmojiPicker aria-label="Emoji" loadEmoji={loadFixture} />
      </UiProvider>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(page);
    document.body.append(container);
    const message = screen.getByRole('textbox', { name: 'Message' });
    message.focus();
    const root = await act(async () => hydrateRoot(container, page));
    expect(message).toHaveFocus();
    act(() => root.unmount());
    container.remove();
    render(
      <UiProvider>
        <input aria-label="Name" autoFocus />
        <EmojiPicker aria-label="Emoji" loadEmoji={loadFixture} />
      </UiProvider>,
    );
    await screen.findByRole('grid');
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
  });

  it('UIC-EMOJI-PICKER-3.2 does not take the id of a dialog it is placed in', async () => {
    const user = userEvent.setup();
    render(
      <DialogTrigger>
        <Button>Choose a status emoji</Button>
        <Dialog title="Status">
          <EmojiPicker loadEmoji={loadFixture} />
        </Dialog>
      </DialogTrigger>,
    );
    await user.click(screen.getByRole('button', { name: 'Choose a status emoji' }));
    const outer = await screen.findByRole('dialog', { name: 'Status' });
    const picker = screen.getByRole('dialog', { name: 'Emoji picker' });
    expect(picker.id).not.toBe(outer.id);
    const ids = Array.from(document.querySelectorAll('[id]'), (element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
