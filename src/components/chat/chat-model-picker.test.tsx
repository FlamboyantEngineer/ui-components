import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { installComposerRow } from '../../../test/composer-fixtures.js';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { collectPackages } from '../../../test/module-imports.js';
import { StarGlyph, WarningGlyph } from '../../core/glyphs.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage, type UiStorage } from '../../core/storage.js';
import { MessageComposer } from '../message-composer/message-composer.js';
import {
  type ChatEffortOption,
  type ChatModelOption,
  ChatModelPicker,
  type ChatModelPickerProps,
} from './chat-model-picker.js';

const efforts: ChatEffortOption[] = [
  { id: 'low', label: 'Low', description: 'Fastest replies' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High', description: 'Thinks longer' },
];

const models: ChatModelOption[] = [
  { id: 'swift', label: 'Swift', description: 'Quick answers', efforts: ['low', 'medium'] },
  { id: 'balanced', label: 'Balanced', description: 'Most work', defaultEffort: 'medium' },
  {
    id: 'deep',
    label: 'Deep',
    chips: [{ label: 'New', tone: 'info' }],
    efforts: ['medium', 'high'],
    defaultEffort: 'high',
  },
  { id: 'classic', label: 'Classic', efforts: [] },
  { id: 'max', label: 'Max', description: 'Big', isDisabled: true, disabledReason: 'Not here' },
];

const trigger = () => screen.getByRole('button', { name: /^Model:/ });

function renderPicker(props: Partial<ChatModelPickerProps> = {}) {
  const user = userEvent.setup();
  const onModelChange = vi.fn();
  const onEffortChange = vi.fn();
  const view = render(
    <ChatModelPicker
      models={models}
      efforts={efforts}
      onModelChange={onModelChange}
      onEffortChange={onEffortChange}
      {...props}
    />,
  );
  return { ...view, user, onModelChange, onEffortChange };
}

/** Opens the menu with a press and returns it once React Aria has shown it. */
async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(trigger());
  return screen.findByRole('menu');
}

/** Chooses the item named `name` in the open menu, then waits until the menu has closed. */
async function choose(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  const menu = await openMenu(user);
  await user.click(within(menu).getByRole('menuitemradio', { name }));
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
}

function renderStored(storage: UiStorage, props: Partial<ChatModelPickerProps> = {}) {
  const user = userEvent.setup();
  const view = render(
    <UiProvider storage={storage}>
      <ChatModelPicker models={models} efforts={efforts} persistKey="composer-model" {...props} />
    </UiProvider>,
  );
  return { ...view, user };
}

const ladder: ChatEffortOption[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium', chips: [{ label: 'Recommended' }] },
  {
    id: 'high',
    label: 'High',
    chips: [{ label: '2× usage', tone: 'warning', icon: WarningGlyph }],
  },
];

const grouped: ChatModelOption[] = [
  { id: 'swift', label: 'Swift', shortcut: 'Ctrl+1' },
  { id: 'balanced', label: 'Balanced', shortcut: 'Ctrl+2', defaultEffort: 'medium' },
  { id: 'classic', label: 'Classic', group: 'more', efforts: [] },
  { id: 'single', label: 'Single', group: 'more', efforts: ['low'] },
];

/** The menu's own rows and separators, top to bottom, without those of its submenus: each row's label and the value at its end. */
function menuRows(menu: HTMLElement) {
  const rows = [...menu.querySelectorAll('[role^=menuitem], [role=separator], hr')].filter(
    (row) => row.closest('[role=menu]') === menu,
  );
  return rows.map((row) => {
    if (row.matches('hr, [role=separator]')) return '—';
    const label = row.querySelector('.ui-menu-item__label')?.textContent ?? '';
    const value = row.querySelector('.ui-menu-item__trailing')?.textContent;
    return value ? `${label} ${value}` : label;
  });
}

function renderGrouped(props: Partial<ChatModelPickerProps> = {}) {
  return renderPicker({
    models: grouped,
    efforts: ladder,
    menuStyle: 'submenus',
    defaultModel: 'balanced',
    ...props,
  });
}

const picker = (pickerModels: ChatModelOption[]) => (
  <MessageComposer endControls={<ChatModelPicker models={pickerModels} efforts={efforts} />} />
);

const controlledPicker = (choice: Partial<ChatModelPickerProps>) => (
  <ChatModelPicker models={models} efforts={efforts} {...choice} />
);

describe('ChatModelPicker', () => {
  it('UIC-CHAT-22.1 ships from the package root without ProseMirror', () => {
    const root = readFileSync(join(process.cwd(), 'src/index.ts'), 'utf8');
    expect(root).toContain("export * from './components/chat/model-picker.js';");
    const entry = 'src/components/chat/model-picker.ts';
    expect(readFileSync(join(process.cwd(), entry), 'utf8')).toMatch(
      /export \{ ChatModelPicker \}/,
    );
    expect(collectPackages(entry).filter((name) => name.includes('prosemirror'))).toEqual([]);
  });

  it('UIC-CHAT-22.2 UIC-CHAT-22.4 shows the model and its effort on a named trigger', () => {
    const { container } = renderPicker({
      defaultModel: 'balanced',
      className: 'extra',
      id: 'picker',
      'data-testid': 'probe',
    });
    const root = container.querySelector('.ui-chat-model-picker');
    expect(root).toBe(trigger());
    expect(root).toHaveClass('ui-button', 'extra');
    expect(root).toHaveAttribute('id', 'picker');
    expect(root).toHaveAttribute('data-testid', 'probe');
    expect(root).toHaveAttribute('data-variant', 'ghost');
    expect(root).toHaveAttribute('data-size', 'sm');
    expect(root).toHaveAttribute('data-has-effort', 'true');
    expect(root).toHaveAttribute('aria-haspopup', 'true');
    expect(root).toHaveAttribute('aria-expanded', 'false');
    expect(root).toHaveAccessibleName('Model: Balanced, Medium effort');
    expect(root).toHaveTextContent('Balanced · Medium');
    expect(container.querySelector('.ui-chat-model-picker__model')).toHaveTextContent('Balanced');
    expect(container.querySelector('.ui-chat-model-picker__effort')).toHaveTextContent('Medium');
    expect(container.querySelector('.ui-button__end-icon')).toBeInTheDocument();
    expectHooksMatchSpec(container, 'CHAT', {
      slots: ['ui-chat-model-picker__model', 'ui-chat-model-picker__effort'],
      callerAttributes: ['data-testid'],
    });
  });

  it('UIC-CHAT-22.2 shows the model alone when it takes no effort, and nothing without models', () => {
    const { container, unmount } = renderPicker({ defaultModel: 'classic' });
    expect(trigger()).toHaveAccessibleName('Model: Classic');
    expect(trigger()).toHaveTextContent(/^Classic$/);
    expect(trigger()).not.toHaveAttribute('data-has-effort');
    expect(container.querySelector('.ui-chat-model-picker__effort')).toBeNull();
    unmount();
    renderPicker({ defaultModel: 'balanced', efforts: undefined });
    expect(trigger()).toHaveAccessibleName('Model: Balanced');
    const { container: empty } = render(<ChatModelPicker models={[]} efforts={efforts} />);
    expect(empty).toBeEmptyDOMElement();
  });

  it('UIC-CHAT-22.3 refuses to open while disabled', async () => {
    const { user } = renderPicker({ isDisabled: true });
    // Disabled on its own, it stays focusable.
    expect(trigger()).toHaveAttribute('aria-disabled', 'true');
    expect(trigger()).toHaveAttribute('data-disabled', 'true');
    await user.click(trigger());
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('UIC-CHAT-22.3 closes an open menu when it or its composer becomes disabled', async () => {
    const user = userEvent.setup();
    const onModelChange = vi.fn();
    const picker = (isDisabled: boolean, isComposerDisabled = false) => (
      <MessageComposer
        isDisabled={isComposerDisabled}
        endControls={
          <ChatModelPicker
            models={models}
            efforts={efforts}
            onModelChange={onModelChange}
            isDisabled={isDisabled}
          />
        }
      />
    );
    const { rerender } = render(picker(false));
    for (const [isDisabled, isComposerDisabled] of [
      [true, false],
      [false, true],
    ] as const) {
      act(() => trigger().focus());
      await user.keyboard('{Enter}');
      expect(await screen.findByRole('menu')).toBeInTheDocument();
      rerender(picker(isDisabled, isComposerDisabled));
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
      if (isComposerDisabled) expect(trigger()).toBeDisabled();
      else await waitFor(() => expect(trigger()).toHaveFocus());
      expect(trigger()).toHaveAttribute('data-disabled', 'true');
      await user.keyboard('{Enter}');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      // Enabled again, the picker leaves the abandoned menu closed and opens on request.
      rerender(picker(false));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    }
    expect(onModelChange).not.toHaveBeenCalled();
    act(() => trigger().focus());
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('menuitemradio', { name: /^Deep/ }));
    expect(onModelChange).toHaveBeenCalledWith('deep');
  });

  it('UIC-CHAT-22.2 UIC-CHAT-23.2 draws a model icon on the trigger and in the menu', async () => {
    const { user } = renderPicker({
      models: models.map((model) => (model.id === 'swift' ? { ...model, icon: StarGlyph } : model)),
    });
    expect(trigger().querySelector('.ui-button__start-icon [data-glyph="star"]')).not.toBeNull();
    const menu = await openMenu(user);
    const swift = within(menu).getByRole('menuitemradio', { name: /^Swift/ });
    expect(swift.querySelector('[data-glyph="star"]')).not.toBeNull();
  });

  it('UIC-CHAT-22.5 shows its icon alone while the composer is compact and is disabled with it', () => {
    const row = installComposerRow();
    const { container, rerender } = render(picker(models));
    row.resize(container, 100, 300);
    const root = container.querySelector('.ui-chat-model-picker');
    expect(root).toBe(trigger());
    expect(root).toHaveAttribute('data-compact', 'true');
    expect(trigger()).toHaveAttribute('data-content', 'icon');
    expect(trigger()).toHaveAccessibleName('Model: Swift, Low effort');
    expect(trigger().querySelector('[data-glyph="sparkles"]')).not.toBeNull();
    expectHooksMatchSpec(container, 'CHAT', { slots: [] });
    rerender(picker([{ id: 'deep', label: 'Deep', icon: StarGlyph }]));
    expect(trigger().querySelector('[data-glyph="star"]')).not.toBeNull();
    rerender(<MessageComposer isDisabled endControls={<ChatModelPicker models={models} />} />);
    expect(trigger()).toBeDisabled();
  });

  it('UIC-CHAT-23.1 UIC-CHAT-23.2 UIC-CHAT-23.3 lists the models, then the efforts the model takes', async () => {
    const { user } = renderPicker({ defaultModel: 'swift', defaultEffort: 'low' });
    const menu = await openMenu(user);
    expect(menu).toHaveClass('ui-menu', 'ui-chat-model-picker__menu');
    expect(menu).toHaveAccessibleName('Model: Swift, Low effort');
    const [modelGroup, effortGroup] = within(menu).getAllByRole('group');
    expect(modelGroup).toHaveAccessibleName('Model');
    expect(effortGroup).toHaveAccessibleName('Effort');
    const modelItems = within(htmlElement(modelGroup)).getAllByRole('menuitemradio');
    expect(modelItems.map((item) => item.textContent)).toEqual([
      'Swift Quick answers',
      'Balanced Most work',
      'Deep New',
      'Classic',
      'Max Not here',
    ]);
    expect(modelItems[0]).toBeChecked();
    for (const item of modelItems.slice(1)) expect(item).not.toBeChecked();
    const badge = modelItems[2]?.querySelector('.ui-badge');
    expect(badge).toHaveTextContent('New');
    expect(badge).toHaveAttribute('data-tone', 'info');
    expect(badge).toHaveAttribute('data-size', 'sm');
    const effortItems = within(htmlElement(effortGroup)).getAllByRole('menuitemradio');
    expect(effortItems.map((item) => item.textContent)).toEqual(['Low Fastest replies', 'Medium']);
    expect(effortItems[0]).toBeChecked();
    expectHooksMatchSpec(document.body, 'CHAT', {
      slots: [
        'ui-chat-model-picker__model',
        'ui-chat-model-picker__effort',
        'ui-chat-model-picker__menu',
      ],
    });
  });

  it('UIC-CHAT-23.5 UIC-CHAT-23.2 lists common models, then Effort and More models items that open submenus', async () => {
    const { user, onEffortChange, onModelChange } = renderGrouped();
    expect(trigger()).toHaveAttribute('data-menu-style', 'submenus');
    const menu = await openMenu(user);
    expect(menu).toHaveAttribute('data-menu-style', 'submenus');
    expect(menuRows(menu)).toEqual(['Swift', 'Balanced', '—', 'Effort Medium', '—', 'More models']);
    expect(within(menu).getByRole('group', { name: 'Model' })).toBeInTheDocument();
    expect(menu.querySelector('.ui-menu-section__header')).toBeNull();
    expect(within(menu).getByRole('menuitemradio', { name: /^Balanced/ })).toBeChecked();
    const swift = within(menu).getByRole('menuitemradio', { name: /^Swift/ });
    expect(swift.querySelector('.ui-menu-item__shortcut')).not.toBeNull();
    const effortItem = within(menu).getByRole('menuitem', { name: 'Effort Medium' });
    expect(effortItem).toHaveAttribute('aria-haspopup', 'menu');
    await user.click(effortItem);
    const submenu = await screen.findByRole('menu', { name: 'Effort Medium' });
    expect(submenu).toHaveClass('ui-menu', 'ui-chat-model-picker__submenu');
    const efforts = within(submenu).getAllByRole('menuitemradio');
    expect(efforts.map((item) => item.textContent)).toEqual([
      'Low',
      'Medium Recommended',
      'High 2× usage',
    ]);
    expect(efforts[1]).toBeChecked();
    const chip = htmlElement(efforts[2]?.querySelector('.ui-chat-model-picker__chip'));
    expect(chip).toHaveClass('ui-badge');
    expect(chip).toHaveAttribute('data-tone', 'warning');
    expect(chip.querySelector('[data-glyph="warning"]')).not.toBeNull();
    expect(efforts[1]?.querySelector('.ui-badge')).toHaveAttribute('data-tone', 'neutral');
    await user.click(within(submenu).getByRole('menuitemradio', { name: /^High/ }));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(onEffortChange).toHaveBeenCalledExactlyOnceWith('high');
    expect(trigger()).toHaveAccessibleName('Model: Balanced, High effort');
    const again = await openMenu(user);
    await user.click(within(again).getByRole('menuitem', { name: 'More models' }));
    const more = await screen.findByRole('menu', { name: 'More models' });
    await user.click(within(more).getByRole('menuitemradio', { name: 'Classic' }));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(onModelChange).toHaveBeenCalledExactlyOnceWith('classic');
    expect(trigger()).toHaveAccessibleName('Model: Classic');
    const last = await openMenu(user);
    expect(menuRows(last)).toEqual(['Swift', 'Balanced', '—', 'More models Classic']);
    expectHooksMatchSpec(document.body, 'CHAT', {
      slots: ['ui-chat-model-picker__model', 'ui-chat-model-picker__menu'],
    });
  });

  it('UIC-CHAT-23.5 opens the submenus by keyboard and keeps the More models in the sections style', async () => {
    const { user, onModelChange } = renderGrouped({ menuStyle: 'sections' });
    const menu = await openMenu(user);
    expect(menuRows(menu)).toEqual([
      'Swift',
      'Balanced',
      'Low',
      'Medium Recommended',
      'High 2× usage',
      'More models',
    ]);
    await user.keyboard('{End}{ArrowRight}');
    const more = await screen.findByRole('menu', { name: 'More models' });
    await waitFor(() =>
      expect(within(more).getByRole('menuitemradio', { name: 'Classic' })).toHaveFocus(),
    );
    await user.keyboard('{Enter}');
    expect(onModelChange).toHaveBeenCalledExactlyOnceWith('classic');
  });

  it('UIC-CHAT-23.6 draws the parts in the caller’s order, then the ones it leaves out', async () => {
    const { user } = renderGrouped({ order: ['more', 'effort', 'more'] });
    const menu = await openMenu(user);
    expect(menuRows(menu)).toEqual(['More models', '—', 'Effort Medium', '—', 'Swift', 'Balanced']);
  });

  it('UIC-CHAT-23.8 leads each part with its info text', async () => {
    const { user } = renderGrouped({
      menuStyle: 'sections',
      modelsInfo: 'Pick per message.',
      effortInfo: 'More effort takes longer.',
      moreModelsInfo: 'Older models.',
    });
    const menu = await openMenu(user);
    expect(
      within(menu).getByRole('group', { name: 'Model Pick per message.' }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole('group', { name: 'Effort More effort takes longer.' }),
    ).toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', { name: 'More models' }));
    const more = await screen.findByRole('menu', { name: 'More models' });
    expect(within(more).getByRole('group', { name: 'Older models.' })).toBeInTheDocument();
  });

  it('UIC-CHAT-23.7 UIC-CHAT-23.8 chooses the effort along a slider that keeps the menu open', async () => {
    const { user, onEffortChange } = renderGrouped({
      effortDisplay: 'slider',
      effortInfo: 'More effort takes longer.',
    });
    const menu = await openMenu(user);
    expect(within(menu).queryByRole('menuitem', { name: /^Effort/ })).not.toBeInTheDocument();
    expect(menuRows(menu)).toEqual(['Swift', 'Balanced', '—', 'More models']);
    const slider = screen.getByRole('slider', { name: 'Effort' });
    expect(slider).toHaveAttribute('aria-valuetext', 'Medium');
    const box = htmlElement(document.querySelector('.ui-chat-model-picker__slider'));
    // The effort comes after the models, so the slider follows the menu.
    expect(menu.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box.querySelector('.ui-chat-model-picker__slider-value')).toHaveTextContent('Medium');
    expect(box.querySelector('.ui-chat-model-picker__slider-info')).toHaveTextContent(
      'More effort takes longer.',
    );
    const marks = box.querySelectorAll('.ui-chat-model-picker__slider-mark');
    expect([...marks].map((mark) => mark.hasAttribute('data-in-range'))).toEqual([
      true,
      true,
      false,
    ]);
    await user.tab();
    expect(slider).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(onEffortChange).toHaveBeenCalledExactlyOnceWith('high');
    expect(slider).toHaveAttribute('aria-valuetext', 'High');
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(trigger()).toHaveAccessibleName('Model: Balanced, High effort');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expectHooksMatchSpec(document.body, 'CHAT', {
      slots: ['ui-chat-model-picker__model', 'ui-chat-model-picker__effort'],
    });
  });

  it('UIC-CHAT-23.7 puts the slider above the menu when the effort comes first, disabled for one effort', async () => {
    const { user } = renderGrouped({
      effortDisplay: 'slider',
      order: ['effort'],
      defaultModel: 'single',
    });
    const menu = await openMenu(user);
    const box = htmlElement(document.querySelector('.ui-chat-model-picker__slider'));
    expect(menu.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(screen.getByRole('slider', { name: 'Effort' })).toBeDisabled();
  });

  it('UIC-CHAT-23.9 fills the slider by the chosen effort, with a mark at every step except under sparkles that animate unless turned off', async () => {
    const steps: ChatEffortOption[] = [
      { id: 'light', label: 'Light' },
      { id: 'medium', label: 'Medium' },
      { id: 'high', label: 'High' },
      { id: 'extra-high', label: 'Extra High' },
      { id: 'max', label: 'Max', sliderFill: 'gradient' },
      { id: 'ultra', label: 'Ultra', sliderFill: 'sparkles' },
    ];
    const props = {
      models: [{ id: 'one', label: 'One', defaultEffort: 'ultra' }],
      efforts: steps,
      effortDisplay: 'slider',
    } as const;
    const { user, rerender } = renderPicker(props);
    await openMenu(user);
    const box = htmlElement(document.querySelector('.ui-chat-model-picker__slider'));
    const marks = () => box.querySelectorAll('.ui-chat-model-picker__slider-mark');
    expect(box).toHaveAttribute('data-fill', 'sparkles');
    expect(marks()).toHaveLength(0);
    expect(box).toHaveAttribute('data-animated', 'true');
    const sparkles = box.querySelectorAll(
      '.ui-chat-model-picker__slider-fill > .ui-chat-model-picker__slider-sparkle',
    );
    expect(sparkles).toHaveLength(8);
    expect([...sparkles].every((sparkle) => sparkle.getAttribute('aria-hidden') === 'true')).toBe(
      true,
    );
    await user.tab();
    await user.keyboard('{ArrowLeft}');
    expect(box).toHaveAttribute('data-fill', 'gradient');
    expect(box.querySelector('.ui-chat-model-picker__slider-sparkle')).toBeNull();
    expect(marks()).toHaveLength(6);
    await user.keyboard('{ArrowLeft}');
    expect(box).not.toHaveAttribute('data-fill');
    rerender(<ChatModelPicker {...props} animated={false} />);
    expect(
      htmlElement(document.querySelector('.ui-chat-model-picker__slider')),
    ).not.toHaveAttribute('data-animated');
  });

  it('UIC-CHAT-23.9 takes any number of host-named steps in the host order, with a fill on any of them', async () => {
    const steps: ChatEffortOption[] = [
      { id: 'quick', label: 'Quick', sliderFill: 'sparkles' },
      { id: 'steady', label: 'Steady' },
      { id: 'careful', label: 'Careful', sliderFill: 'gradient' },
    ];
    const { user } = renderPicker({
      models: [{ id: 'one', label: 'One', defaultEffort: 'quick' }],
      efforts: steps,
      effortDisplay: 'slider',
    });
    await openMenu(user);
    const box = htmlElement(document.querySelector('.ui-chat-model-picker__slider'));
    const slider = screen.getByRole('slider', { name: 'Effort' });
    expect(slider).toHaveAttribute('aria-valuetext', 'Quick');
    expect(slider).toHaveAttribute('max', '2');
    expect(box).toHaveAttribute('data-fill', 'sparkles');
    expect(box.querySelectorAll('.ui-chat-model-picker__slider-mark')).toHaveLength(0);
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(slider).toHaveAttribute('aria-valuetext', 'Steady');
    expect(box).not.toHaveAttribute('data-fill');
    expect(box.querySelectorAll('.ui-chat-model-picker__slider-mark')).toHaveLength(3);
    await user.keyboard('{End}');
    expect(slider).toHaveAttribute('aria-valuetext', 'Careful');
    expect(box).toHaveAttribute('data-fill', 'gradient');
  });

  it('UIC-CHAT-23.4 UIC-CHAT-24.2 chooses an effort by pointer and closes the menu', async () => {
    const { user, onEffortChange, onModelChange } = renderPicker({ defaultModel: 'balanced' });
    await choose(user, /^High/);
    expect(onEffortChange).toHaveBeenCalledExactlyOnceWith('high');
    expect(onModelChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveAccessibleName('Model: Balanced, High effort');
    await waitFor(() => expect(trigger()).toHaveFocus());
    await choose(user, /^High/);
    expect(onEffortChange).toHaveBeenCalledTimes(1);
  });

  it('UIC-CHAT-23.4 UIC-CHAT-24.1 chooses a model by keyboard and type-to-select', async () => {
    const { user, onModelChange, onEffortChange } = renderPicker({ defaultModel: 'balanced' });
    trigger().focus();
    await user.keyboard('{ArrowDown}');
    const menu = await screen.findByRole('menu');
    await waitFor(() =>
      expect(within(menu).getByRole('menuitemradio', { name: /^Swift/ })).toHaveFocus(),
    );
    await user.keyboard('d');
    expect(within(menu).getByRole('menuitemradio', { name: /^Deep/ })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onModelChange).toHaveBeenCalledExactlyOnceWith('deep');
    // Deep takes the current effort, so it stays without a report.
    expect(onEffortChange).not.toHaveBeenCalled();
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(trigger()).toHaveAccessibleName('Model: Deep, Medium effort');
    await user.keyboard('{ArrowUp}');
    const reopened = await screen.findByRole('menu');
    const high = within(reopened).getByRole('menuitemradio', { name: /^High/ });
    await waitFor(() => expect(high).toHaveFocus());
    await user.keyboard(' ');
    expect(onEffortChange).toHaveBeenCalledExactlyOnceWith('high');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger()).toHaveFocus());
    await user.keyboard('{Enter}');
    await screen.findByRole('menu');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(onModelChange).toHaveBeenCalledTimes(1);
  });

  it('UIC-CHAT-24.2 moves the effort when the chosen model does not take it', async () => {
    const { user, onModelChange, onEffortChange } = renderPicker({
      defaultModel: 'balanced',
      defaultEffort: 'low',
    });
    await choose(user, /^Deep/);
    expect(onModelChange).toHaveBeenLastCalledWith('deep');
    expect(onEffortChange).toHaveBeenLastCalledWith('high');
    expect(trigger()).toHaveAccessibleName('Model: Deep, High effort');
    await choose(user, /^Swift/);
    expect(onEffortChange).toHaveBeenLastCalledWith('low');
    expect(trigger()).toHaveAccessibleName('Model: Swift, Low effort');
  });

  it('UIC-CHAT-23.1 UIC-CHAT-24.2 hides the efforts while the model takes none and keeps the held effort', async () => {
    const { user, onEffortChange } = renderPicker({
      defaultModel: 'classic',
      defaultEffort: 'high',
    });
    const menu = await openMenu(user);
    expect(within(menu).getAllByRole('group')).toHaveLength(1);
    expect(within(menu).queryByRole('group', { name: 'Effort' })).not.toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitemradio', { name: /^Deep/ }));
    expect(onEffortChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveAccessibleName('Model: Deep, High effort');
  });

  it('UIC-CHAT-23.2 UIC-CHAT-24.1 keeps an unavailable model listed with its reason, out of reach', async () => {
    const { user, onModelChange } = renderPicker({ defaultModel: 'max' });
    expect(trigger()).toHaveAccessibleName('Model: Swift, Low effort');
    trigger().focus();
    await user.keyboard('{ArrowDown}');
    const menu = await screen.findByRole('menu');
    await waitFor(() =>
      expect(within(menu).getByRole('menuitemradio', { name: /^Swift/ })).toHaveFocus(),
    );
    await user.keyboard('m');
    const max = within(menu).getByRole('menuitemradio', { name: 'Max Not here' });
    expect(max).toHaveFocus();
    expect(max).toHaveAttribute('aria-disabled', 'true');
    expect(max).toHaveAttribute('data-disabled', 'true');
    await user.keyboard('{Enter}');
    await user.click(max);
    expect(onModelChange).not.toHaveBeenCalled();
    expect(menu).toBeInTheDocument();
  });

  it('UIC-CHAT-24.1 UIC-CHAT-24.2 follows controlled values and reports the choices', async () => {
    const { user, onModelChange, onEffortChange, rerender } = renderPicker({
      model: 'balanced',
      effort: 'low',
    });
    await choose(user, /^Deep/);
    expect(onModelChange).toHaveBeenCalledExactlyOnceWith('deep');
    expect(onEffortChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveAccessibleName('Model: Balanced, Low effort');
    rerender(
      <ChatModelPicker
        models={models}
        efforts={efforts}
        model="deep"
        effort="low"
        onEffortChange={onEffortChange}
      />,
    );
    // Deep does not take the controlled effort, so it shows its own default.
    expect(trigger()).toHaveAccessibleName('Model: Deep, High effort');
    expect(onEffortChange).toHaveBeenCalledExactlyOnceWith('high');
    rerender(<ChatModelPicker models={models} efforts={efforts} model="max" />);
    expect(trigger()).toHaveAccessibleName('Model: Max, Low effort');
  });

  it('UIC-CHAT-24.2 UIC-CHAT-24.3 saves and reports a fallback only after the host accepts the requested model', async () => {
    const storage = createMemoryStorage();
    const user = userEvent.setup();
    const onModelChange = vi.fn();
    const onEffortChange = vi.fn();
    const pickerFor = (model: string) => (
      <UiProvider storage={storage}>
        <ChatModelPicker
          models={models}
          efforts={efforts}
          model={model}
          defaultEffort="low"
          persistKey="composer-model"
          onModelChange={onModelChange}
          onEffortChange={onEffortChange}
        />
      </UiProvider>
    );
    const { rerender } = render(pickerFor('balanced'));
    await choose(user, /^Deep/);
    rerender(pickerFor('balanced'));
    expect(onModelChange).toHaveBeenCalledExactlyOnceWith('deep');
    expect(trigger()).toHaveAccessibleName('Model: Balanced, Low effort');
    expect(storage.getItem('composer-model')).toBeNull();
    expect(onEffortChange).not.toHaveBeenCalled();
    rerender(pickerFor('deep'));
    expect(trigger()).toHaveAccessibleName('Model: Deep, High effort');
    expect(JSON.parse(storage.getItem('composer-model') ?? '')).toEqual({ effort: 'high' });
    rerender(pickerFor('deep'));
    expect(onEffortChange).toHaveBeenCalledExactlyOnceWith('high');
  });

  it('UIC-CHAT-24.2 discards a pending fallback when the host selects a different model', async () => {
    const { user, onEffortChange, rerender } = renderPicker({
      model: 'balanced',
      defaultEffort: 'low',
    });
    await choose(user, /^Deep/);
    const props = { models, efforts, defaultEffort: 'low', onEffortChange };
    rerender(<ChatModelPicker {...props} model="swift" />);
    rerender(<ChatModelPicker {...props} model="deep" />);
    expect(onEffortChange).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-24.3 keeps the uncontrolled choice in the provider storage', async () => {
    const storage = createMemoryStorage();
    const { user, unmount } = renderStored(storage);
    expect(trigger()).toHaveAccessibleName('Model: Swift, Low effort');
    await choose(user, /^Deep/);
    expect(JSON.parse(storage.getItem('composer-model') ?? '')).toEqual({
      model: 'deep',
      effort: 'high',
    });
    unmount();
    renderStored(storage);
    expect(trigger()).toHaveAccessibleName('Model: Deep, High effort');
  });

  it('UIC-CHAT-24.3 falls back from a stored choice it cannot use', () => {
    const storage = createMemoryStorage({ 'composer-model': 'not json' });
    const { unmount } = renderStored(storage, { defaultModel: 'balanced' });
    expect(trigger()).toHaveAccessibleName('Model: Balanced, Medium effort');
    unmount();
    storage.setItem('composer-model', JSON.stringify({ model: 'gone', effort: 'high' }));
    renderStored(storage, { defaultModel: 'balanced' });
    expect(trigger()).toHaveAccessibleName('Model: Balanced, High effort');
  });

  it('UIC-CHAT-24.3 stores only the values the caller does not control', async () => {
    const storage = createMemoryStorage();
    const { user } = renderStored(storage, { model: 'swift' });
    await choose(user, /^Medium/);
    expect(trigger()).toHaveAccessibleName('Model: Swift, Medium effort');
    expect(JSON.parse(storage.getItem('composer-model') ?? '')).toEqual({ effort: 'medium' });
  });

  it('UIC-COMPOSITION-5.1 keeps the last controlled model and effort once the host lets go of them', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender } = render(controlledPicker({ model: 'deep', effort: 'medium' }));
    expect(trigger()).toHaveTextContent(/Deep.*Medium/);
    rerender(controlledPicker({ effort: 'medium' }));
    expect(trigger()).toHaveTextContent(/Deep.*Medium/);
    rerender(controlledPicker({}));
    expect(trigger()).toHaveTextContent(/Deep.*Medium/);
  });
});
