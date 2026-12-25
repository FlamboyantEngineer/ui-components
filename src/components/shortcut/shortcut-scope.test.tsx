import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { hydrateServerHtml } from '../../../test/hydrate.js';
import type { CollectionSelectionProps } from '../../core/events.js';
import { Button } from '../button/button.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { ListView, ListViewItem } from '../list-row/list-row.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { SelectField } from '../select-field/select-field.js';
import type { ShortcutChord, ShortcutSequence } from './shortcut-format.js';
import { type ShortcutOptions, ShortcutScope, useShortcut } from './shortcut-scope.js';

interface ActionProps extends ShortcutOptions {
  name: string;
  shortcut: ShortcutChord | ShortcutSequence | null;
  onPress: (name: string) => void;
}

/** A button that runs on its shortcut and publishes it as `aria-keyshortcuts`. */
function Action({ name, shortcut, onPress, ...options }: ActionProps) {
  const { ariaKeyShortcuts } = useShortcut(shortcut, () => onPress(name), options);
  return (
    <button type="button" aria-keyshortcuts={ariaKeyShortcuts}>
      {name}
    </button>
  );
}

function press(init: KeyboardEventInit, target: EventTarget = document.body) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

function showJobs(props: Pick<CollectionSelectionProps, 'selectionMode'> = {}) {
  const ran = vi.fn();
  render(
    <>
      <Action name="Delete" shortcut="D" onPress={ran} />
      <ListView aria-label="Tasks" {...props}>
        <ListViewItem id="apples" title="Apples" />
        <ListViewItem id="job" title="Job" />
      </ListView>
    </>,
  );
  act(() => screen.getByRole('row', { name: 'Apples' }).focus());
  return ran;
}

describe('ShortcutScope and useShortcut', () => {
  it('UIC-SHORTCUT-4.1 answers in the innermost focused scope once, then outer scopes, then the document', async () => {
    const user = userEvent.setup();
    const ran = vi.fn();
    render(
      <>
        <Action name="Document" shortcut="N" onPress={ran} />
        <ShortcutScope aria-label="Outer">
          <Action name="Outer" shortcut="N" onPress={ran} />
          <ShortcutScope>
            <Action name="Inner" shortcut="N" onPress={ran} />
          </ShortcutScope>
        </ShortcutScope>
      </>,
    );
    screen.getByRole('button', { name: 'Inner' }).focus();
    await user.keyboard('n');
    expect(ran.mock.calls).toEqual([['Inner']]);
    screen.getByRole('button', { name: 'Outer' }).focus();
    await user.keyboard('n');
    screen.getByRole('button', { name: 'Document' }).focus();
    await user.keyboard('n');
    expect(ran.mock.calls).toEqual([['Inner'], ['Outer'], ['Document']]);
    expectHooksMatchSpec(document.body, 'SHORTCUT');
  });

  it('UIC-SHORTCUT-4.1 lets the latest of one scope claim, and a disabled scope or shortcut stay silent', async () => {
    const user = userEvent.setup();
    const ran = vi.fn();
    const { rerender } = render(
      <ShortcutScope>
        <Action name="First" shortcut="Ctrl+J" onPress={ran} />
        <Action name="Second" shortcut="Ctrl+J" onPress={ran} />
      </ShortcutScope>,
    );
    screen.getByRole('button', { name: 'First' }).focus();
    await user.keyboard('{Control>}j{/Control}');
    expect(ran.mock.calls).toEqual([['Second']]);
    rerender(
      <ShortcutScope isDisabled>
        <Action name="First" shortcut="Ctrl+J" onPress={ran} />
        <Action name="Second" shortcut="Ctrl+J" onPress={ran} />
      </ShortcutScope>,
    );
    expect(document.querySelector('.ui-shortcut-scope')).toHaveAttribute('data-disabled', 'true');
    await user.keyboard('{Control>}j{/Control}');
    rerender(
      <ShortcutScope>
        <Action name="First" shortcut="Ctrl+J" onPress={ran} />
        <Action name="Second" shortcut="Ctrl+J" onPress={ran} isDisabled />
      </ShortcutScope>,
    );
    await user.keyboard('{Control>}j{/Control}');
    expect(ran.mock.calls).toEqual([['Second'], ['First']]);
  });

  it('UIC-SHORTCUT-4.1 lets an outer scope silence a global shortcut without blocking a fallback', async () => {
    const user = userEvent.setup();
    const ran = vi.fn();
    const actions = (isDisabled: boolean) => (
      <>
        <Action name="Document" shortcut="X" onPress={ran} />
        <ShortcutScope isDisabled={isDisabled}>
          <ShortcutScope>
            <Action name="Global" shortcut="X" onPress={ran} isGlobal />
          </ShortcutScope>
        </ShortcutScope>
      </>
    );
    const { rerender } = render(actions(false));
    await user.tab();
    expect(screen.getByRole('button', { name: 'Document' })).toHaveFocus();
    await user.keyboard('x');
    rerender(actions(true));
    await user.keyboard('x');
    await user.tab();
    await user.keyboard('x');
    rerender(actions(false));
    await user.keyboard('x');
    expect(ran.mock.calls).toEqual([['Global'], ['Document'], ['Document'], ['Global']]);
  });

  it('UIC-SHORTCUT-4.2 leaves a press in a modal to the scopes within it, and a handled press alone', () => {
    const ran = vi.fn();
    render(
      <>
        <Action name="Document" shortcut="Ctrl+J" onPress={ran} />
        <div role="dialog" aria-modal="true" aria-label="Settings">
          <ShortcutScope>
            <Action name="Dialog" shortcut="Ctrl+J" onPress={ran} />
          </ShortcutScope>
          <button type="button">Plain</button>
        </div>
      </>,
    );
    press({ key: 'j', ctrlKey: true }, screen.getByRole('button', { name: 'Plain' }));
    expect(ran).not.toHaveBeenCalled();
    const event = press(
      { key: 'j', ctrlKey: true },
      screen.getByRole('button', { name: 'Dialog' }),
    );
    expect(ran.mock.calls).toEqual([['Dialog']]);
    expect(event.defaultPrevented).toBe(true);
    const handled = new KeyboardEvent('keydown', {
      key: 'j',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    handled.preventDefault();
    act(() => {
      document.body.dispatchEvent(handled);
    });
    expect(ran).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a drawer', 'ui-drawer', {}, false],
    ['the command palette', 'ui-command-palette', {}, false],
    ['a modal tour', 'ui-tour', {}, false],
    ['a leaving drawer', 'ui-drawer', { 'data-exiting': 'true' }, true],
    ['a non-modal modal', 'ui-dialog', { 'data-non-modal': 'true' }, true],
    ['a non-modal tour', 'ui-tour', { 'data-non-modal': 'true' }, true],
  ] as const)(
    'UIC-SHORTCUT-4.2 holds document-wide shortcuts from a press inside %s as it should',
    (_, hook, data, answers) => {
      const ran = vi.fn();
      render(
        <>
          <Action name="Document" shortcut="Ctrl+J" onPress={ran} />
          <div className={hook} {...data}>
            <button type="button">Inside</button>
          </div>
        </>,
      );
      press({ key: 'j', ctrlKey: true }, screen.getByRole('button', { name: 'Inside' }));
      expect(ran).toHaveBeenCalledTimes(answers ? 1 : 0);
    },
  );

  describe('in an open overlay', () => {
    const fruits = ['Apple', 'Jackfruit', 'Kiwi'].map((label) => ({ id: label, label }));

    it.each([
      ['a select', <SelectField key="select" label="Fruit" options={fruits} />, 'option'],
      ['a menu', <DropdownMenu key="menu" label="Fruit" items={fruits} />, 'menuitem'],
      [
        'a popover',
        <PopoverTrigger key="popover">
          <Button>Fruit</Button>
          <Popover title="Pick">
            <button type="button">Apple</button>
          </Popover>
        </PopoverTrigger>,
        'button',
      ],
    ] as const)(
      'UIC-SHORTCUT-4.2 leaves a letter that finds nothing in %s to it',
      async (_, overlay, role) => {
        const user = userEvent.setup();
        const ran = vi.fn();
        render(
          <>
            <Action name="Delete" shortcut="D" onPress={ran} />
            {overlay}
          </>,
        );
        await user.click(screen.getByRole('button', { name: /Fruit/ }));
        const item = await screen.findByRole(role, { name: 'Apple' });
        act(() => item.focus());
        await user.keyboard('d');
        expect(ran).not.toHaveBeenCalled();
        await user.keyboard('{Escape}');
        await waitFor(() => expect(item).not.toBeInTheDocument());
        await user.keyboard('d');
        expect(ran).toHaveBeenCalledOnce();
      },
    );

    it('UIC-SHORTCUT-4.2 answers in a popover that leaves the page usable', async () => {
      const user = userEvent.setup();
      const ran = vi.fn();
      render(
        <>
          <Action name="Delete" shortcut="D" onPress={ran} />
          <PopoverTrigger>
            <Button>Filters</Button>
            <Popover title="Filters" isNonModal>
              <button type="button">Recent</button>
            </Popover>
          </PopoverTrigger>
        </>,
      );
      await user.click(screen.getByRole('button', { name: 'Filters' }));
      const recent = await screen.findByRole('button', { name: 'Recent' });
      act(() => recent.focus());
      await user.keyboard('d');
      expect(ran).toHaveBeenCalledOnce();
    });
  });

  describe('typing to find a row', () => {
    it('UIC-SHORTCUT-4.4 leaves every letter of the word to the list', async () => {
      const user = userEvent.setup();
      const ran = showJobs();
      await user.keyboard('jod');
      expect(screen.getByRole('row', { name: 'Job' })).toHaveFocus();
      expect(ran).not.toHaveBeenCalled();
    });

    it('UIC-SHORTCUT-4.4 answers a letter that starts no word, and one after the word ended', async () => {
      vi.useFakeTimers();
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const ran = showJobs();
      await user.keyboard('dd');
      expect(ran).toHaveBeenCalledTimes(2);
      await user.keyboard('j');
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      await user.keyboard('d');
      expect(ran).toHaveBeenCalledTimes(3);
      await user.keyboard('j{ArrowUp}d');
      expect(ran).toHaveBeenCalledTimes(4);
    });

    it('UIC-SHORTCUT-4.4 answers a letter right after Space selected the row', async () => {
      const user = userEvent.setup();
      const ran = showJobs({ selectionMode: 'multiple' });
      await user.keyboard(' ');
      expect(screen.getByRole('row', { name: 'Apples' })).toHaveAttribute('aria-selected', 'true');
      await user.keyboard('d');
      expect(ran).toHaveBeenCalledOnce();
    });
  });

  it('UIC-SHORTCUT-4.3 runs a sequence, and expires or cancels it predictably', () => {
    vi.useFakeTimers();
    const ran = vi.fn();
    render(<Action name="Inbox" shortcut={['G', 'I']} onPress={ran} sequenceTimeout={500} />);
    expect(screen.getByRole('button', { name: 'Inbox' })).not.toHaveAttribute('aria-keyshortcuts');
    expect(press({ key: 'g' }).defaultPrevented).toBe(true);
    press({ key: 'Shift' });
    press({ key: 'i' });
    expect(ran).toHaveBeenCalledTimes(1);
    press({ key: 'g' });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(press({ key: 'i' }).defaultPrevented).toBe(false);
    press({ key: 'g' });
    press({ key: 'x' });
    press({ key: 'i' });
    expect(ran).toHaveBeenCalledTimes(1);
    press({ key: 'g' });
    press({ key: 'g' });
    press({ key: 'i' });
    expect(ran).toHaveBeenCalledTimes(2);
  });

  it('UIC-SHORTCUT-4.3 awaits the next chord without end when sequenceTimeout is infinite', () => {
    vi.useFakeTimers();
    const ran = vi.fn();
    render(<Action name="Inbox" shortcut={['G', 'I']} onPress={ran} sequenceTimeout={Infinity} />);
    press({ key: 'g' });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    press({ key: 'i' });
    expect(ran).toHaveBeenCalledTimes(1);
  });

  it('UIC-SHORTCUT-4.3 expires only the shortcuts whose own deadline has passed', () => {
    vi.useFakeTimers();
    const ran = vi.fn();
    render(
      <>
        <Action name="Inbox" shortcut={['G', 'I']} sequenceTimeout={500} onPress={ran} />
        <Action name="Drafts" shortcut={['G', 'D']} sequenceTimeout={2000} onPress={ran} />
      </>,
    );
    press({ key: 'g' });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(press({ key: 'i' }).defaultPrevented).toBe(false);
    press({ key: 'g' });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    press({ key: 'd' });
    expect(ran.mock.calls).toEqual([['Drafts']]);
  });

  it('UIC-SHORTCUT-4.3 keeps waiting for a registered sequence when its peer unmounts', () => {
    const ran = vi.fn();
    const inbox = <Action name="Inbox" shortcut={['G', 'I']} onPress={ran} />;
    const { rerender } = render(
      <>
        {inbox}
        <Action name="Drafts" shortcut={['G', 'D']} onPress={ran} />
      </>,
    );
    press({ key: 'g' });
    rerender(<>{inbox}</>);
    press({ key: 'i' });
    expect(ran.mock.calls).toEqual([['Inbox']]);
  });

  it('UIC-SHORTCUT-4.3 waits through the repeats of a held first key', () => {
    const ran = vi.fn();
    render(<Action name="Inbox" shortcut={['G', 'I']} onPress={ran} />);
    press({ key: 'g' });
    expect(press({ key: 'g', repeat: true }).defaultPrevented).toBe(true);
    press({ key: 'i' });
    expect(ran).toHaveBeenCalledTimes(1);
  });

  it('UIC-SHORTCUT-1.8 UIC-SHORTCUT-4.4 ignores a keydown without a key, and answers on inputs that take no text', () => {
    const ran = vi.fn();
    render(
      <>
        <Action name="Save" shortcut="Ctrl+S" onPress={ran} />
        <input type="checkbox" aria-label="Done" />
        <input type="text" aria-label="Title" />
      </>,
    );
    const autofill = new Event('keydown', { bubbles: true, cancelable: true });
    expect(() => act(() => document.body.dispatchEvent(autofill))).not.toThrow();
    press({ key: 's', ctrlKey: true }, screen.getByRole('checkbox', { name: 'Done' }));
    expect(ran).toHaveBeenCalledTimes(1);
    press({ key: 's', ctrlKey: true }, screen.getByRole('textbox', { name: 'Title' }));
    expect(ran).toHaveBeenCalledTimes(1);
  });

  it('UIC-SHORTCUT-4.3 lets the first shortcut a chord matches decide between a chord and a sequence', () => {
    const ran = vi.fn();
    render(
      <>
        <Action name="Go" shortcut="G" onPress={ran} />
        <ShortcutScope>
          <Action name="Inbox" shortcut={['G', 'I']} onPress={ran} />
        </ShortcutScope>
      </>,
    );
    const inbox = screen.getByRole('button', { name: 'Inbox' });
    press({ key: 'g' }, inbox);
    press({ key: 'i' }, inbox);
    press({ key: 'g' });
    expect(ran.mock.calls).toEqual([['Inbox'], ['Go']]);
  });

  it('UIC-SHORTCUT-4.4 leaves fields, repeats, compositions and browser chords alone unless allowed', () => {
    const ran = vi.fn();
    render(
      <>
        <input aria-label="Name" />
        <Action name="Plain" shortcut="Ctrl+J" onPress={ran} />
        <Action name="Close" shortcut="Ctrl+W" onPress={ran} />
      </>,
    );
    const field = screen.getByRole('textbox', { name: 'Name' });
    press({ key: 'j', ctrlKey: true }, field);
    press({ key: 'j', ctrlKey: true, repeat: true });
    press({ key: 'j', ctrlKey: true, isComposing: true });
    press({ key: 'w', ctrlKey: true });
    expect(ran).not.toHaveBeenCalled();
    render(
      <>
        <Action name="Anywhere" shortcut="Ctrl+M" onPress={ran} allowsEditable allowsRepeat />
        <Action name="Owned close" shortcut="Ctrl+W" onPress={ran} allowsReserved />
      </>,
    );
    press({ key: 'm', ctrlKey: true, repeat: true }, field);
    press({ key: 'w', ctrlKey: true });
    expect(ran.mock.calls).toEqual([['Anywhere'], ['Owned close']]);
  });

  it('UIC-SHORTCUT-4.4 claims the repeats of a held chord without running it again', () => {
    const ran = vi.fn();
    render(
      <>
        <input aria-label="Name" />
        <Action name="Save" shortcut="Ctrl+S" onPress={ran} />
        <Action name="Play" shortcut="Space" onPress={ran} />
        <Action name="Inbox" shortcut={['G', 'I']} onPress={ran} />
      </>,
    );
    press({ key: 's', ctrlKey: true });
    expect(press({ key: 's', ctrlKey: true, repeat: true }).defaultPrevented).toBe(true);
    expect(press({ key: ' ', repeat: true }).defaultPrevented).toBe(true);
    expect(press({ key: 'g', repeat: true }).defaultPrevented).toBe(false);
    const field = screen.getByRole('textbox', { name: 'Name' });
    expect(press({ key: ' ', repeat: true }, field).defaultPrevented).toBe(false);
    expect(ran.mock.calls).toEqual([['Save']]);
  });

  it('UIC-SHORTCUT-4.4 rechecks a shortcut against the reserved chords when its chord changes', () => {
    const ran = vi.fn();
    const { rerender } = render(<Action name="Close" shortcut="Ctrl+W" onPress={ran} />);
    for (let count = 0; count < 3; count += 1) press({ key: 'w', ctrlKey: true });
    expect(ran).not.toHaveBeenCalled();
    rerender(<Action name="Close" shortcut="Ctrl+E" onPress={ran} />);
    press({ key: 'e', ctrlKey: true });
    expect(ran.mock.calls).toEqual([['Close']]);
    rerender(<Action name="Close" shortcut="Ctrl+W" onPress={ran} />);
    press({ key: 'w', ctrlKey: true });
    expect(ran).toHaveBeenCalledOnce();
  });

  it('UIC-SHORTCUT-4.5 calls the latest callback, publishes its chord and goes with its owner', () => {
    const calls: string[] = [];
    function Counter() {
      const [count, setCount] = useState(0);
      const { ariaKeyShortcuts } = useShortcut('Ctrl+J', () => {
        calls.push(`press ${count}`);
        setCount(count + 1);
      });
      return <output aria-keyshortcuts={ariaKeyShortcuts}>{count}</output>;
    }
    const { unmount } = render(<Counter />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-keyshortcuts', 'Control+J');
    press({ key: 'j', ctrlKey: true });
    press({ key: 'j', ctrlKey: true });
    expect(calls).toEqual(['press 0', 'press 1']);
    unmount();
    press({ key: 'j', ctrlKey: true });
    expect(calls).toHaveLength(2);
  });

  it('UIC-SHORTCUT-4.5 keeps a scope in another document to that document', () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const inner = frame.contentDocument;
    if (!inner) throw new Error('No frame document');
    const ran = vi.fn();
    const { unmount } = render(
      <ShortcutScope>
        <Action name="Framed" shortcut="Ctrl+J" onPress={ran} />
      </ShortcutScope>,
      { container: inner.body },
    );
    press({ key: 'j', ctrlKey: true });
    expect(ran).not.toHaveBeenCalled();
    const button = inner.querySelector('button');
    if (!button) throw new Error('No framed button');
    press({ key: 'j', ctrlKey: true }, button);
    expect(ran.mock.calls).toEqual([['Framed']]);
    unmount();
    frame.remove();
  });

  it('UIC-SHORTCUT-4.5 hydrates aria-keyshortcuts in the server notation, then the detected one', async () => {
    vi.resetModules();
    vi.stubGlobal('navigator', { platform: 'MacIntel' });
    const fresh = await import('./shortcut-scope.js');
    function Save() {
      const { ariaKeyShortcuts } = fresh.useShortcut('Ctrl+S', () => undefined);
      return (
        <button type="button" aria-keyshortcuts={ariaKeyShortcuts}>
          Save
        </button>
      );
    }
    const { serverHtml, onRecoverableError } = await hydrateServerHtml(<Save />);
    expect(serverHtml).toContain('aria-keyshortcuts="Control+S"');
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Meta+S',
    );
  });
});
