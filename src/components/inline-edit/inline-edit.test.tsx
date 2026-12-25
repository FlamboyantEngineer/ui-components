import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, StrictMode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { pressComposingKeys } from '../../../test/composition.js';
import { type Deferred, deferred } from '../../../test/deferred.js';
import { elementOf, htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { deepActive, inShadow, ShadowHost } from '../../../test/shadow-fixtures.js';
import type { CallbackResult } from '../../core/props.js';
import { isEmptyValue } from '../../utils/is-empty-value.js';
import { NumberField } from '../number-field/number-field.js';
import { InlineEdit, type InlineEditProps } from './inline-edit.js';

/** An inline edit whose saved value follows its saves. */
function Saved(props: Omit<InlineEditProps, 'value' | 'onSave'> & { initial?: string }) {
  const { initial = 'Rye loaf', ...rest } = props;
  const [value, setValue] = useState(initial);
  return <InlineEdit {...rest} value={value} onSave={setValue} />;
}

const read = () => screen.getByRole('button', { name: /^Edit Title/ });
const textbox = () => screen.getByRole('textbox', { name: 'Title' });

/** A custom editor whose buttons commit chosen values and change the value being edited. */
function ChoiceEditor({
  onSave,
  value = 'start',
}: {
  onSave: (next: string | null) => CallbackResult;
  value?: string | null;
}) {
  return (
    <InlineEdit<string | null>
      label="Title"
      value={value}
      onSave={onSave}
      defaultEditing
      renderValue={(saved) => saved ?? 'none'}
      renderEditor={({ value: current, onChange, commit }) => (
        <>
          <output aria-label="Draft">{String(current)}</output>
          <button type="button" onClick={() => commit('first')}>
            Commit first
          </button>
          <button type="button" onClick={() => commit('second')}>
            Commit second
          </button>
          <button type="button" onClick={() => commit(null)}>
            Commit none
          </button>
          <button type="button" onClick={() => commit()}>
            Commit draft
          </button>
          <button type="button" onClick={() => onChange('third')}>
            Type third
          </button>
        </>
      )}
    />
  );
}

const draft = () => screen.getByRole('status', { name: 'Draft' });

/** A host that saves when told: `onSave` waits for the promise it adds to `saves`. */
function queuedSaves() {
  const saves: Deferred[] = [];
  const onSave = vi.fn((_next: string | null) => {
    const save = deferred();
    saves.push(save);
    return save.promise;
  });
  return { saves, onSave };
}

describe('InlineEdit', { timeout: 15_000 }, () => {
  it('UIC-INLINE-EDIT-1.1 leaves F2 with a modifier to the system', async () => {
    const user = userEvent.setup();
    render(<Saved label="Title" />);
    await user.tab();
    await user.keyboard('{Control>}{F2}{/Control}{Alt>}{F2}{/Alt}');
    expect(read()).toHaveFocus();
    await user.keyboard('{F2}');
    expect(textbox()).toHaveFocus();
  });

  it('UIC-INLINE-EDIT-1.1 UIC-INLINE-EDIT-1.9 shows the value in a read view button', () => {
    const { container, rerender } = render(
      <InlineEdit
        label="Title"
        value="Rye loaf"
        onSave={() => {}}
        className="extra"
        id="title"
        data-lab="title"
      />,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root.tagName).toBe('DIV');
    expect(root).toHaveClass('ui-inline-edit', 'extra');
    expect(root).toHaveAttribute('id', 'title');
    expect(root).toHaveAttribute('data-lab', 'title');
    expect(root).not.toHaveAttribute('data-editing');
    expect(read()).toHaveClass('ui-inline-edit__read');
    expect(read().querySelector('.ui-inline-edit__value')).toHaveTextContent('Rye loaf');
    expect(read().querySelector('.ui-inline-edit__icon')).toHaveAttribute('data-glyph', 'edit');
    expectHooksMatchSpec(container, 'INLINE-EDIT', {
      slots: ['read', 'value', 'icon'],
      callerAttributes: ['data-lab'],
    });
    rerender(<InlineEdit label="Title" value="  " placeholder="Add a title" onSave={() => {}} />);
    expect(root).toHaveAttribute('data-empty', 'true');
    expect(read().querySelector('.ui-inline-edit__placeholder')).toHaveTextContent('Add a title');
    expect(read().querySelector('.ui-inline-edit__value')).toBeNull();
    rerender(
      <InlineEdit<number>
        label="Servings"
        value={4}
        renderValue={(servings) => `${servings} servings`}
        onSave={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: /^Edit Servings/ })).toHaveTextContent('4 servings');
  });

  it('UIC-INLINE-EDIT-1.1 treats nullish, blank and empty lists as empty', () => {
    expect([null, undefined, '', ' ', []].every(isEmptyValue)).toBe(true);
    expect([0, 'a', ['a'], false].some(isEmptyValue)).toBe(false);
  });

  it('UIC-INLINE-EDIT-1.2 UIC-INLINE-EDIT-1.3 opens the editor on a press, Enter, Space or F2', async () => {
    const user = userEvent.setup();
    const onEditingChange = vi.fn();
    const { container } = render(<Saved label="Title" onEditingChange={onEditingChange} />);
    const root = htmlElement(container.firstElementChild);
    await user.click(read());
    expect(root).toHaveAttribute('data-editing', 'true');
    expect(onEditingChange).toHaveBeenLastCalledWith(true);
    expect(textbox()).toHaveFocus();
    expect(textbox()).toHaveValue('Rye loaf');
    expect(elementOf(textbox(), 'HTMLInputElement').selectionStart).toBe(0);
    expect(elementOf(textbox(), 'HTMLInputElement').selectionEnd).toBe(8);
    expect(container.querySelector('.ui-inline-edit__control')).toContainElement(textbox());
    expect(container.querySelector('.ui-field')).not.toHaveAttribute('data-dirty');
    expectHooksMatchSpec(container, 'INLINE-EDIT', { slots: ['editor', 'control'] });
    await user.keyboard('{Escape}');
    expect(onEditingChange).toHaveBeenLastCalledWith(false);
    for (const key of ['{Enter}', ' ', '{F2}']) {
      read().focus();
      await user.keyboard(key);
      expect(textbox()).toHaveFocus();
      await user.keyboard('{Escape}');
      expect(read()).toHaveFocus();
    }
  });

  it('UIC-INLINE-EDIT-1.2 UIC-FOCUS-SCOPE-2.8 opens on its first control inside a shadow root', async () => {
    render(
      <ShadowHost name="edit">
        <Saved label="Title" />
      </ShadowHost>,
    );
    const button = inShadow('edit').getByRole('button', { name: /^Edit Title/ });
    act(() => button.focus());
    // React Aria presses need its shadow DOM flag, which stays off in unit tests (UIC-PORTAL-1.8).
    // eslint-disable-next-line testing-library/prefer-user-event -- React Aria presses need its shadow DOM flag, off in unit tests
    fireEvent.keyDown(button, { key: 'F2' });
    const field = await inShadow('edit').findByRole('textbox', { name: 'Title' });
    expect(deepActive()).toBe(field);
    expect(elementOf(field, 'HTMLInputElement').selectionStart).toBe(0);
    expect(elementOf(field, 'HTMLInputElement').selectionEnd).toBe(8);
  });

  it('UIC-INLINE-EDIT-1.2 opens under control without taking focus on mount', async () => {
    const user = userEvent.setup();
    const onEditingChange = vi.fn();
    const { rerender } = render(
      <InlineEdit label="Title" value="Rye loaf" onSave={() => {}} isEditing />,
    );
    expect(textbox()).not.toHaveFocus();
    rerender(
      <InlineEdit
        label="Title"
        value="Rye loaf"
        onSave={() => {}}
        isEditing={false}
        onEditingChange={onEditingChange}
      />,
    );
    await user.click(read());
    expect(onEditingChange).toHaveBeenCalledWith(true);
    expect(read()).toBeInTheDocument();
    rerender(<InlineEdit label="Title" value="Rye loaf" onSave={() => {}} isEditing />);
    expect(textbox()).toHaveFocus();
  });

  it('UIC-INLINE-EDIT-1.2 UIC-INLINE-EDIT-1.3 reopens a controlled editor at the saved value', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const editor = (isEditing: boolean) => (
      <InlineEdit label="Title" value="Rye loaf" onSave={onSave} isEditing={isEditing} />
    );
    const { rerender } = render(editor(false));
    rerender(editor(true));
    await user.clear(textbox());
    await user.type(textbox(), 'Draft');
    rerender(editor(false));
    rerender(editor(true));
    expect(textbox()).toHaveValue('Rye loaf');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('UIC-INLINE-EDIT-1.2 focuses the first editor part that takes focus', async () => {
    const user = userEvent.setup();
    render(
      <InlineEdit
        label="Title"
        value="Rye loaf"
        onSave={() => {}}
        renderEditor={({ value, onChange, label }) => (
          <>
            <input type="hidden" name="id" value="7" />
            <fieldset disabled>
              <input aria-label="Locked" />
            </fieldset>
            <div hidden>
              <button type="button">Hidden</button>
            </div>
            <div inert>
              <input aria-label="Inert" />
            </div>
            <button type="button" tabIndex={-1}>
              Skipped
            </button>
            <button
              type="button"
              ref={(element) => {
                // A part that refuses focus is passed over for the next one.
                if (element) element.focus = () => undefined;
              }}
            >
              Refuses focus
            </button>
            <input
              aria-label={label}
              value={value}
              onChange={(event) => onChange(event.target.value)}
            />
          </>
        )}
      />,
    );
    await user.click(read());
    expect(textbox()).toHaveFocus();
    expect(textbox()).toHaveProperty('selectionStart', 0);
    expect(textbox()).toHaveProperty('selectionEnd', 8);
  });

  it('UIC-INLINE-EDIT-1.2 opens at first with defaultEditing', () => {
    render(<InlineEdit label="Title" value="Rye loaf" onSave={() => {}} defaultEditing />);
    expect(textbox()).not.toHaveFocus();
    expect(textbox()).toHaveValue('Rye loaf');
  });

  it('UIC-INLINE-EDIT-1.4 saves on Enter and returns focus to the read view', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<InlineEdit label="Title" value="Rye loaf" onSave={onSave} />);
    await user.click(read());
    await user.keyboard('Seeded rye{Enter}');
    expect(onSave).toHaveBeenCalledWith('Seeded rye');
    expect(read()).toHaveFocus();
    await user.click(read());
    await user.keyboard('{Enter}');
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(read()).toHaveFocus();
  });

  it('UIC-INLINE-EDIT-1.4 saves the value at Enter, not keys typed right after it', async () => {
    const user = userEvent.setup({ delay: null });
    const onSave = vi.fn();
    render(<InlineEdit label="Title" value="Rye loaf" onSave={onSave} />);
    await user.click(read());
    await user.clear(textbox());
    await user.keyboard('Abc{Enter}def');
    await act(
      () =>
        new Promise((resolve) => {
          setTimeout(resolve, 10);
        }),
    );
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith('Abc');
  });

  it('UIC-INLINE-EDIT-1.4 UIC-INLINE-EDIT-1.5 leaves Enter and Escape to an input method while it composes', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<InlineEdit label="Title" value="Rye loaf" onSave={onSave} />);
    await user.click(read());
    await user.keyboard('Seeded rye');
    pressComposingKeys(textbox());
    expect(onSave).not.toHaveBeenCalled();
    expect(textbox()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onSave).toHaveBeenCalledWith('Seeded rye');
  });

  it('UIC-INLINE-EDIT-1.4 saves when focus leaves the editor', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <>
        <InlineEdit label="Title" value="Rye loaf" onSave={onSave} showActions />
        <button type="button">Elsewhere</button>
      </>,
    );
    await user.click(read());
    await user.keyboard('Seeded rye');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
    await user.tab();
    await user.tab();
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('Seeded rye'));
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });

  it('UIC-INLINE-EDIT-1.4 compares by structure, so a reordered equal value only closes', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <InlineEdit<{ from: number; to: number }>
        label="Hours"
        value={{ from: 9, to: 17 }}
        renderValue={(hours) => `${hours.from} to ${hours.to}`}
        onSave={onSave}
        renderEditor={({ commit }) => (
          <>
            <button type="button" onClick={() => commit({ to: 17, from: 9 })}>
              Same
            </button>
            <button type="button" onClick={() => commit({ from: 8, to: 17 })}>
              Earlier
            </button>
          </>
        )}
      />,
    );
    await user.click(screen.getByRole('button', { name: /^Edit Hours/ }));
    await user.click(screen.getByRole('button', { name: 'Same' }));
    expect(onSave).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: /^Edit Hours/ }));
    await user.click(screen.getByRole('button', { name: 'Earlier' }));
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ from: 8, to: 17 });
  });

  it('UIC-INLINE-EDIT-1.4 lets an editor save a value it chooses and keeps Enter in a text area', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <InlineEdit
        label="Notes"
        value="Rest overnight"
        onSave={onSave}
        renderEditor={({ value, onChange, commit, label }) => (
          <>
            <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
            <button type="button" onClick={() => commit('Bake at dawn')}>
              Preset
            </button>
          </>
        )}
      />,
    );
    await user.click(screen.getByRole('button', { name: /^Edit Notes/ }));
    const area = screen.getByRole('textbox', { name: 'Notes' });
    await user.keyboard('{Enter}');
    expect(onSave).not.toHaveBeenCalled();
    expect(area).toHaveValue('Rest overnight\n');
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSave).toHaveBeenCalledWith('Rest overnight\n');
    await user.click(screen.getByRole('button', { name: /^Edit Notes/ }));
    await user.click(screen.getByRole('button', { name: 'Preset' }));
    expect(onSave).toHaveBeenLastCalledWith('Bake at dawn');
  });

  it('UIC-INLINE-EDIT-1.3 draws a caller editor such as a number field', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <InlineEdit<number>
        label="Servings"
        value={4}
        onSave={onSave}
        renderEditor={({ value, onChange, label }) => (
          <NumberField
            label={label}
            labelLayout="control-only"
            value={value}
            onChange={(next) => onChange(next ?? 0)}
          />
        )}
      />,
    );
    await user.click(screen.getByRole('button', { name: /^Edit Servings/ }));
    const field = screen.getByRole('textbox', { name: 'Servings' });
    expect(field).toHaveFocus();
    await user.keyboard('{ArrowUp}{Enter}');
    expect(onSave).toHaveBeenCalledWith(5);
  });

  it.each([
    ['Enter', '{Enter}'],
    ['focus leaving', '{Tab}'],
  ])('UIC-INLINE-EDIT-1.4 saves the text a number field takes in on %s', async (_, key) => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <>
        <InlineEdit<number | null>
          label="Servings"
          value={1}
          onSave={onSave}
          renderEditor={({ value, onChange, label }) => (
            <NumberField
              label={label}
              labelLayout="control-only"
              value={value}
              tracksChanges={false}
              onChange={onChange}
            />
          )}
        />
        <button type="button">After</button>
      </>,
    );
    await user.click(screen.getByRole('button', { name: /^Edit Servings/ }));
    await user.keyboard(`42${key}`);
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(42));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('UIC-INLINE-EDIT-1.4 drops a save on leaving when its owner closes or reopens the editor first', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onEditingChange = vi.fn();
    const view = (isEditing: boolean) => (
      <>
        <InlineEdit
          label="Title"
          value="Rye loaf"
          onSave={onSave}
          isEditing={isEditing}
          onEditingChange={onEditingChange}
        />
        <button type="button">Elsewhere</button>
      </>
    );
    const { rerender } = render(view(false));
    rerender(view(true));
    await user.click(textbox());
    await user.keyboard('{Control>}a{/Control}Cancelled draft');
    act(() => screen.getByRole('button', { name: 'Elsewhere' }).focus());
    rerender(view(false));
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
    });
    expect(onSave).not.toHaveBeenCalled();
    rerender(view(true));
    await user.click(textbox());
    await user.keyboard('{Control>}a{/Control}Reopened');
    // Closed and reopened before the save on leaving runs: a new session.
    act(() => screen.getByRole('button', { name: 'Elsewhere' }).focus());
    rerender(view(false));
    rerender(view(true));
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
    });
    expect(onSave).not.toHaveBeenCalled();
    // The reopened editor stays open: the earlier session's save neither saves nor closes it.
    expect(onEditingChange).not.toHaveBeenCalled();
    await user.click(textbox());
    await user.keyboard('{Control>}a{/Control}Kept');
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('Kept'));
  });

  it('UIC-INLINE-EDIT-1.5 cancels on Escape without saving and stops the key', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onOuterKey = vi.fn<(key: string) => void>();
    render(
      <div onKeyDown={(event) => onOuterKey(event.key)}>
        <InlineEdit label="Title" value="Rye loaf" onSave={onSave} />
      </div>,
    );
    await user.click(read());
    await user.keyboard('Seeded{Escape}');
    expect(onSave).not.toHaveBeenCalled();
    expect(onOuterKey).not.toHaveBeenCalledWith('Escape');
    expect(read()).toHaveFocus();
    expect(read()).toHaveTextContent('Rye loaf');
    await user.click(read());
    expect(textbox()).toHaveValue('Rye loaf');
  });

  it('UIC-INLINE-EDIT-1.6 UIC-INLINE-EDIT-2.1 waits on a pending save and shows a failure', async () => {
    const user = userEvent.setup();
    let save = deferred();
    const onSave = vi.fn(() => save.promise);
    const { container } = render(<InlineEdit label="Title" value="Rye loaf" onSave={onSave} />);
    const root = htmlElement(container.firstElementChild);
    await user.click(read());
    await user.keyboard('Seeded rye{Enter}');
    expect(root).toHaveAttribute('data-pending', 'true');
    expect(textbox()).toHaveAccessibleDescription('Saving');
    expect(root).not.toHaveTextContent('Validating');
    await user.keyboard('{Escape}{Enter}');
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(textbox()).toBeInTheDocument();
    await act(async () => save.reject(new Error('The title is taken.')));
    expect(root).not.toHaveAttribute('data-pending');
    expect(root).toHaveAttribute('data-invalid', 'true');
    const alert = screen.getByRole('alert');
    expect(alert.parentElement).toHaveClass('ui-inline-edit__error', 'ui-inline-error');
    expect(alert).toHaveTextContent('The title is taken.');
    expect(textbox()).toHaveValue('Seeded rye');
    expectHooksMatchSpec(container, 'INLINE-EDIT', { slots: ['error'] });
    save = deferred();
    expect(textbox()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await act(async () => save.reject('nope'));
    expect(screen.getByRole('alert')).toHaveTextContent('The change could not be saved.');
    save = deferred();
    expect(textbox()).toHaveFocus();
    await user.keyboard('{Enter}');
    await act(async () => save.resolve());
    expect(read()).toHaveFocus();
    expect(root).not.toHaveAttribute('data-invalid');
  });

  it('UIC-INLINE-EDIT-1.6 leaves the saving state when a hidden Activity drops the save', async () => {
    const user = userEvent.setup();
    const save = deferred();
    const onSave = vi.fn(() => save.promise);
    const edit = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <InlineEdit label="Title" value="Rye loaf" onSave={onSave} />
      </Activity>
    );
    const { container, rerender } = render(edit('visible'));
    const root = htmlElement(container.firstElementChild);
    await user.click(read());
    await user.keyboard('Seeded rye{Enter}');
    expect(root).toHaveAttribute('data-pending', 'true');
    rerender(edit('hidden'));
    rerender(edit('visible'));
    await act(async () => save.resolve());
    expect(root).not.toHaveAttribute('data-pending');
    expect(textbox()).toHaveValue('Seeded rye');
    expect(textbox()).not.toHaveAccessibleDescription('Saving');
  });

  it('UIC-INLINE-EDIT-1.6 keeps edits made while a save runs and saves them when asked', async () => {
    const user = userEvent.setup();
    const { saves, onSave } = queuedSaves();
    function Owner() {
      const [value, setValue] = useState('Rye loaf');
      return (
        <InlineEdit
          label="Title"
          value={value}
          onSave={async (next) => {
            await onSave(next);
            setValue(next);
          }}
        />
      );
    }
    render(<Owner />);
    await user.click(read());
    await user.clear(textbox());
    await user.keyboard('first edit{Enter}');
    await user.keyboard(' extra');
    expect(textbox()).toHaveValue('first edit extra');
    await act(async () => saves[0]?.resolve());
    expect(textbox()).toHaveValue('first edit extra');
    expect(onSave).toHaveBeenCalledTimes(1);

    await user.keyboard('{Enter} more{Enter}');
    expect(onSave).toHaveBeenLastCalledWith('first edit extra');
    await act(async () => saves[1]?.resolve());
    expect(onSave).toHaveBeenLastCalledWith('first edit extra more');
    expect(textbox()).toHaveValue('first edit extra more');
    await act(async () => saves[2]?.resolve());
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(read()).toHaveTextContent('first edit extra more');
    expect(read()).toHaveFocus();
  });

  it('UIC-INLINE-EDIT-1.6 keeps an edit made after a queued commit when the queue runs', async () => {
    const user = userEvent.setup();
    const { saves, onSave } = queuedSaves();
    render(<ChoiceEditor onSave={onSave} />);
    await user.click(screen.getByRole('button', { name: 'Commit first' }));
    await user.click(screen.getByRole('button', { name: 'Commit second' }));
    expect(draft()).toHaveTextContent('second');
    await user.click(screen.getByRole('button', { name: 'Type third' }));
    await act(async () => saves[0]?.resolve());
    expect(onSave.mock.calls).toEqual([['first'], ['second']]);
    expect(draft()).toHaveTextContent('third');
    await act(async () => saves[1]?.resolve());
    expect(draft()).toHaveTextContent('third');
    await user.click(screen.getByRole('button', { name: 'Commit draft' }));
    expect(onSave).toHaveBeenLastCalledWith('third');
    await act(async () => saves[2]?.resolve());
    expect(screen.queryByRole('status', { name: 'Draft' })).not.toBeInTheDocument();
  });

  it('UIC-INLINE-EDIT-1.4 UIC-INLINE-EDIT-1.6 saves an explicit null, at once or queued', async () => {
    const user = userEvent.setup();
    const { saves, onSave } = queuedSaves();
    const { unmount } = render(<ChoiceEditor onSave={onSave} />);
    await user.click(screen.getByRole('button', { name: 'Commit first' }));
    await user.click(screen.getByRole('button', { name: 'Commit none' }));
    await act(async () => saves[0]?.resolve());
    expect(onSave.mock.calls).toEqual([['first'], [null]]);
    expect(draft()).toHaveTextContent('null');
    await act(async () => saves[1]?.resolve());
    expect(screen.queryByRole('status', { name: 'Draft' })).not.toBeInTheDocument();
    unmount();

    onSave.mockClear();
    render(<ChoiceEditor onSave={onSave} />);
    await user.click(screen.getByRole('button', { name: 'Commit none' }));
    expect(onSave.mock.calls).toEqual([[null]]);
  });

  it('UIC-INLINE-EDIT-1.6 keeps later edits when a queued commit fails, under an owner that follows saves', async () => {
    const user = userEvent.setup();
    const { saves, onSave } = queuedSaves();
    function Owner() {
      const [value, setValue] = useState<string | null>('start');
      return (
        <ChoiceEditor
          value={value}
          onSave={async (next) => {
            await onSave(next);
            setValue(next);
          }}
        />
      );
    }
    const { container } = render(<Owner />);
    await user.click(screen.getByRole('button', { name: 'Commit first' }));
    await user.click(screen.getByRole('button', { name: 'Commit second' }));
    await user.click(screen.getByRole('button', { name: 'Type third' }));
    await act(async () => saves[0]?.resolve());
    expect(draft()).toHaveTextContent('third');
    await act(async () => saves[1]?.reject(new Error('Offline.')));
    expect(draft()).toHaveTextContent('third');
    expect(container.firstElementChild).toHaveAttribute('data-invalid');
    expect(screen.getByText('Offline.')).toBeInTheDocument();
  });

  it('UIC-INLINE-EDIT-1.6 starts a queued save with the onSave current when it starts', async () => {
    const first = deferred();
    const saveA = vi.fn(() => first.promise);
    const saveB = vi.fn(() => Promise.reject(new Error('Locked by another editor.')));
    let commitNext!: (value: string) => void;
    const view = (onSave: (value: string) => Promise<void>) => (
      <InlineEdit
        label="Title"
        value="Initial"
        onSave={onSave}
        defaultEditing
        renderEditor={({ commit }) => {
          commitNext = commit;
          return null;
        }}
      />
    );
    const { rerender } = render(view(saveA));
    act(() => commitNext('First'));
    rerender(view(saveB));
    act(() => commitNext('Second'));
    await act(async () => {
      first.resolve();
      await first.promise;
    });
    expect(saveA.mock.calls).toEqual([['First']]);
    expect(saveB.mock.calls).toEqual([['Second']]);
    expect(await screen.findByText('Locked by another editor.')).toBeInTheDocument();
  });

  it('UIC-INLINE-EDIT-1.2 UIC-INLINE-EDIT-1.6 ignores a save that settles after its session ended', async () => {
    const user = userEvent.setup();
    let save = deferred();
    const onSave = vi.fn(() => save.promise);
    const onEditingChange = vi.fn();
    const editor = (isEditing: boolean) => (
      <InlineEdit
        label="Title"
        value="Rye loaf"
        onSave={onSave}
        isEditing={isEditing}
        onEditingChange={onEditingChange}
      />
    );
    const { rerender, unmount, container } = render(editor(true));
    await user.clear(textbox());
    await user.keyboard('first{Enter}');
    rerender(editor(false));
    rerender(editor(true));
    expect(container.firstElementChild).not.toHaveAttribute('data-pending');
    await user.clear(textbox());
    await user.keyboard('second');
    await act(async () => save.resolve());
    expect(textbox()).toHaveValue('second');
    expect(onEditingChange).not.toHaveBeenCalled();

    save = deferred();
    await user.keyboard('{Enter}');
    expect(onSave).toHaveBeenLastCalledWith('second');
    unmount();
    await act(async () => save.reject(new Error('Too late.')));
    expect(onEditingChange).not.toHaveBeenCalled();
  });

  it('UIC-INLINE-EDIT-1.7 draws save and cancel buttons', async () => {
    const user = userEvent.setup();
    const save = deferred();
    const onSave = vi.fn(() => save.promise);
    const { container } = render(
      <InlineEdit label="Title" value="Rye loaf" onSave={onSave} showActions />,
    );
    await user.click(read());
    expectHooksMatchSpec(container, 'INLINE-EDIT', { slots: ['actions', 'save', 'cancel'] });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(read()).toHaveFocus();
    await user.click(read());
    await user.keyboard('Seeded');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith('Seeded');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await act(async () => save.resolve());
    expect(read()).toHaveFocus();
  });

  it('UIC-INLINE-EDIT-1.4 UIC-INLINE-EDIT-1.7 cancels on a press that takes no focus, and saves a press that leaves focus nowhere', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<InlineEdit label="Title" value="Rye loaf" onSave={onSave} showActions />);
    await user.click(read());
    await user.keyboard('{Control>}a{/Control}Changed');
    // As in browsers that focus no button on a press: the editor blurs to nothing, then the click.
    const pressWithoutFocus = async (target: HTMLElement) => {
      // user-event always focuses the pressed button, so the press is made of separate events.
      /* eslint-disable testing-library/prefer-user-event -- user-event always focuses the pressed button */
      fireEvent.pointerDown(target);
      act(() => textbox().blur());
      // A press lasts longer than the editor's wait before it saves on leaving.
      await act(
        async () =>
          new Promise((done) => {
            setTimeout(done, 10);
          }),
      );
      fireEvent.pointerUp(target);
      fireEvent.click(target);
      /* eslint-enable testing-library/prefer-user-event */
      await act(
        async () =>
          new Promise((done) => {
            setTimeout(done, 10);
          }),
      );
    };
    await pressWithoutFocus(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(read()).toBeInTheDocument();
    await user.click(read());
    await user.keyboard('{Control>}a{/Control}Changed');
    await pressWithoutFocus(htmlElement(textbox().closest('.ui-inline-edit__editor')));
    expect(onSave).toHaveBeenCalledWith('Changed');
  });

  it('UIC-INLINE-EDIT-1.4 saves on leaving after a pointer press is cancelled', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <>
        <InlineEdit label="Title" value="Rye loaf" onSave={onSave} />
        <button type="button">Next</button>
      </>,
    );
    await user.click(read());
    await user.keyboard('Seeded');
    const input = textbox();
    await user.pointer({ target: input, keys: '[MouseLeft>]' });

    fireEvent.pointerCancel(input, { pointerId: 1 });
    await user.tab();
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('Seeded'));
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
  });

  it('UIC-INLINE-EDIT-1.2 takes no focus when its effects run again over the same state', () => {
    render(
      <StrictMode>
        <InlineEdit label="Title" value="Rye loaf" onSave={() => {}} isEditing />
      </StrictMode>,
    );
    expect(textbox()).not.toHaveFocus();
  });

  it('UIC-INLINE-EDIT-1.8 keeps a disabled value read only', async () => {
    const user = userEvent.setup();
    const onEditingChange = vi.fn();
    const { container } = render(
      <InlineEdit
        label="Title"
        value="Rye loaf"
        onSave={() => {}}
        isDisabled
        onEditingChange={onEditingChange}
      />,
    );
    expect(container.firstElementChild).toHaveAttribute('data-disabled', 'true');
    expect(read()).toBeDisabled();
    expect(container.querySelector('.ui-inline-edit__icon')).toBeNull();
    await user.click(read());
    expect(onEditingChange).not.toHaveBeenCalled();
  });

  it('UIC-INLINE-EDIT-1.8 freezes an open editor once disabled, keeping its draft', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const view = (isDisabled: boolean) => (
      <InlineEdit
        label="Title"
        value="Initial"
        onSave={onSave}
        isDisabled={isDisabled}
        showActions
      />
    );
    const { rerender } = render(view(false));
    await user.click(read());
    await user.keyboard('{Control>}a{/Control}Draft');
    rerender(view(true));
    expect(textbox()).toBeDisabled();
    expect(textbox()).toHaveValue('Draft');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.blur(textbox());
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
    });
    expect(onSave).not.toHaveBeenCalled();
    expect(textbox()).toHaveValue('Draft');
    rerender(view(false));
    expect(textbox()).toBeEnabled();
    await user.click(textbox());
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('Draft'));
  });

  it('UIC-INLINE-EDIT-1.8 lets a running save finish but starts no queued save once disabled', async () => {
    const first = deferred();
    const onSave = vi.fn(() => first.promise);
    let commitNext!: (value: string) => void;
    const view = (isDisabled: boolean) => (
      <InlineEdit
        label="Title"
        value="Initial"
        onSave={onSave}
        isDisabled={isDisabled}
        defaultEditing
        renderEditor={({ commit, isDisabled: isEditorDisabled }) => {
          commitNext = commit;
          return <span>{isEditorDisabled ? 'Frozen' : 'Editable'}</span>;
        }}
      />
    );
    const { rerender } = render(view(false));
    act(() => commitNext('First'));
    act(() => commitNext('Second'));
    expect(onSave).toHaveBeenCalledTimes(1);
    rerender(view(true));
    expect(screen.getByText('Frozen')).toBeInTheDocument();
    act(() => commitNext('Third'));
    await act(async () => {
      first.resolve();
      await first.promise;
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Frozen')).toBeInTheDocument();
    rerender(view(false));
    act(() => commitNext('Third'));
    expect(onSave).toHaveBeenLastCalledWith('Third');
  });

  it('UIC-INLINE-EDIT-2.1 names the read view by its label and the value it shows', () => {
    const { rerender } = render(<Saved label="Title" />);
    expect(read()).toHaveAccessibleName('Edit Title Rye loaf');
    expect(read().querySelector('.ui-visually-hidden')).toHaveTextContent('Edit Title');
    rerender(<InlineEdit label="Title" value="" placeholder="Add a title" onSave={() => {}} />);
    expect(read()).toHaveAccessibleName('Edit Title Add a title');
  });
});
