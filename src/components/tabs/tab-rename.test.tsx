import { act, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { pressComposingKeys } from '../../../test/composition.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { Key } from '../../core/props.js';
import { Tabs, TabsContent, TabsList, type TabsListProps, TabsTrigger } from './tabs.js';

interface Fruit {
  id: string;
  name: string;
}

const fruit: Fruit[] = [
  { id: 'apple', name: 'Apple' },
  { id: 'banana', name: 'Banana' },
  { id: 'cherry', name: 'Cherry' },
];

/** Renameable fruit tabs that apply each rename, reporting it to `onRename`. */
function Renameable({
  onRename,
  disabledKeys,
  ...list
}: Partial<TabsListProps> & { disabledKeys?: Key[] }) {
  const [items, setItems] = useState(fruit);
  return (
    <Tabs disabledKeys={disabledKeys}>
      <TabsList
        aria-label="Fruit"
        onRename={(key, name) => {
          onRename?.(key, name);
          setItems((current) =>
            current.map((item) => (item.id === key ? { ...item, name } : item)),
          );
        }}
        {...list}
      >
        {items.map((item) => (
          <TabsTrigger key={item.id} id={item.id}>
            {item.name}
          </TabsTrigger>
        ))}
      </TabsList>
      {items.map((item) => (
        <TabsContent key={item.id} id={item.id}>
          About {item.name}
        </TabsContent>
      ))}
    </Tabs>
  );
}

const tab = (name: string) => screen.getByRole('tab', { name });
const field = () => screen.getByRole('textbox');

// Fields driven by userEvent are slow in jsdom on a busy machine.
describe('Tab renaming', { timeout: 15_000 }, () => {
  it('UIC-TABS-3.1 follows a name the owner changes while the field is untouched', async () => {
    const onRename = vi.fn();
    const show = (name: string) => (
      <Tabs>
        <TabsList aria-label="Fruit" onRename={onRename}>
          <TabsTrigger id="a">{name}</TabsTrigger>
          <TabsTrigger id="b">Cherry</TabsTrigger>
        </TabsList>
      </Tabs>
    );
    const user = userEvent.setup();
    const { rerender } = render(show('Apple'));
    await user.dblClick(tab('Apple'));
    rerender(show('Mango'));
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Rename Mango' });
    expect(input).toHaveValue('Mango');
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(onRename).not.toHaveBeenCalled();
    await user.keyboard('{F2}');
    await user.keyboard('Fig');
    rerender(show('Plum'));
    expect(field()).toHaveValue('Fig');
    await user.keyboard('{Enter}');
    expect(onRename).toHaveBeenCalledExactlyOnceWith('a', 'Fig');
  });

  it('UIC-TABS-3.1 opens a name field over a double-clicked tab and renames it on Enter', async () => {
    const onRename = vi.fn();
    const { container } = render(<Renameable onRename={onRename} />);
    await userEvent.dblClick(tab('Banana'));
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Rename Banana' });
    expect(input).toHaveFocus();
    expect(input).toHaveValue('Banana');
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 6]);
    expect(tab('Banana')).toHaveAttribute('data-renaming', 'true');
    // A tab holds no control: the field sits after the list.
    expect(screen.getByRole('tablist').contains(input)).toBe(false);
    expect(input.parentElement).toHaveClass('ui-tabs__rename');
    expect(input.parentElement).toHaveStyle({ position: 'absolute' });
    expectHooksMatchSpec(container, 'TABS', { slots: ['rename', 'rename-input'] });

    await userEvent.keyboard('{Control>}a{/Control}  Plantain {Enter}');
    expect(onRename).toHaveBeenCalledWith('banana', 'Plantain');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(tab('Plantain')).toHaveFocus();
    expect(tab('Plantain')).not.toHaveAttribute('data-renaming');
  });

  it('UIC-TABS-3.1 leaves Enter and Escape to an input method while it composes', async () => {
    const onRename = vi.fn();
    render(<Renameable onRename={onRename} />);
    await userEvent.dblClick(tab('Banana'));
    await userEvent.keyboard('{Control>}a{/Control}Plantain');
    const input = screen.getByRole('textbox', { name: 'Rename Banana' });
    pressComposingKeys(input);
    expect(onRename).not.toHaveBeenCalled();
    expect(input).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onRename).toHaveBeenCalledWith('banana', 'Plantain');
  });

  it('UIC-TABS-3.1 renames the focused tab with F2 and keeps its keys from the list', async () => {
    const onRemove = vi.fn();
    render(<Renameable onRemove={onRemove} />);
    await userEvent.tab();
    expect(tab('Apple')).toHaveFocus();
    await userEvent.keyboard('{F2}');
    expect(field()).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}{Backspace}{Delete}{Home}');
    expect(onRemove).not.toHaveBeenCalled();
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue('Appl');
  });

  it('UIC-TABS-3.1 leaves F2 with a modifier to the system and the page', async () => {
    const user = userEvent.setup();
    render(<Renameable />);
    await user.click(tab('Apple'));
    await user.keyboard('{Control>}{F2}{/Control}{Alt>}{F2}{/Alt}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await user.keyboard('{F2}');
    expect(field()).toHaveFocus();
  });

  it('UIC-TABS-3.1 abandons the edit on Escape, and on a blank or unchanged name', async () => {
    const onRename = vi.fn();
    render(<Renameable onRename={onRename} />);
    await userEvent.dblClick(tab('Cherry'));
    await userEvent.keyboard('Plum{Escape}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(tab('Cherry')).toHaveFocus();
    await userEvent.keyboard('{F2}{Enter}');
    await userEvent.keyboard('{F2}{Control>}a{/Control}   {Enter}');
    expect(onRename).not.toHaveBeenCalled();
    expect(tab('Cherry')).toHaveFocus();
  });

  it('UIC-TABS-3.1 renames the tab when focus leaves the field', async () => {
    const onRename = vi.fn();
    render(
      <>
        <Renameable onRename={onRename} />
        <button type="button">Elsewhere</button>
      </>,
    );
    await userEvent.dblClick(tab('Apple'));
    await userEvent.keyboard('{End} pie');
    await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(onRename).toHaveBeenCalledWith('apple', 'Apple pie');
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });

  it.each(['blur', 'Enter', 'Escape'] as const)(
    'UIC-TABS-3.1 handles F2 then %s once in Strict Mode',
    async (end) => {
      const user = userEvent.setup();
      const onRename = vi.fn();
      render(
        <>
          <Renameable onRename={onRename} />
          <button type="button">Elsewhere</button>
        </>,
        { reactStrictMode: true },
      );
      await user.tab();
      await user.keyboard('{F2}');
      expect(field()).toHaveFocus();
      await user.keyboard('Pear');
      if (end === 'blur') await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
      else await user.keyboard(`{${end}}`);
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      if (end === 'Escape') expect(onRename).not.toHaveBeenCalled();
      else expect(onRename).toHaveBeenCalledExactlyOnceWith('apple', 'Pear');
    },
  );

  it('UIC-TABS-3.1 keeps the field open when focus returns to the renamed tab', async () => {
    render(<Renameable />);
    await userEvent.dblClick(tab('Banana'));
    act(() => tab('Banana').focus());
    await act(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(resolve);
        }),
    );
    expect(field()).toHaveFocus();
  });

  it('UIC-TABS-3.1 renames no disabled tab', async () => {
    render(<Renameable disabledKeys={['banana']} />);
    await userEvent.dblClick(tab('Banana'));
    fireEvent.doubleClick(tab('Banana'));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('UIC-TABS-3.2 shows the message of a refused name and keeps the field open on Enter', async () => {
    const onRename = vi.fn();
    const validateName = vi.fn((_key: Key, name: string) =>
      fruit.some((item) => item.name === name) ? `${name} is taken.` : null,
    );
    const { container } = render(<Renameable onRename={onRename} validateName={validateName} />);
    await userEvent.dblClick(tab('Apple'));
    await userEvent.keyboard('{Control>}a{/Control}Cherry');
    expect(validateName).toHaveBeenLastCalledWith('apple', 'Cherry');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveAttribute('data-invalid', 'true');
    expect(field()).toHaveAccessibleDescription('Cherry is taken.');
    expectHooksMatchSpec(container, 'TABS', { slots: ['rename-error'] });
    await userEvent.keyboard('{Enter}');
    expect(field()).toHaveFocus();
    expect(onRename).not.toHaveBeenCalled();

    await userEvent.keyboard('{Backspace}ies');
    expect(field()).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('Cherry is taken.')).not.toBeInTheDocument();
    await userEvent.keyboard('{Control>}a{/Control}Apple');
    expect(validateName).not.toHaveBeenLastCalledWith('apple', 'Apple');
    expect(field()).not.toHaveAttribute('aria-invalid');
  });

  it('UIC-TABS-3.2 abandons a refused name when focus leaves the field', async () => {
    const onRename = vi.fn();
    render(<Renameable onRename={onRename} validateName={() => 'Names are fixed.'} />);
    await userEvent.dblClick(tab('Apple'));
    await userEvent.keyboard('Plum');
    act(() => field().blur());
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(onRename).not.toHaveBeenCalled();
  });
});
