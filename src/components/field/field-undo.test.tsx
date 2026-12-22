import { act, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TextField } from '../../../test/field-fixtures.js';
import { TextField as LibraryTextField } from '../text-field/text-field.js';
import { type FieldUndo, getFieldUndo, registerFieldUndo } from './field-undo.js';
import { FieldMenus } from './menus/index.js';

function TwoFields() {
  return (
    <>
      <TextField label="Fruit" options={{ defaultValue: 'Fig' }} />
      <TextField label="City" options={{ defaultValue: 'Oslo' }} />
    </>
  );
}

type User = ReturnType<typeof userEvent.setup>;

/** Presses `keys` and reports whether the `z` keydown they produced was left to the browser. */
async function pressUnhandled(user: User, keys: string): Promise<boolean> {
  let pressed: KeyboardEvent | undefined;
  const listen = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() === 'z') pressed = event;
  };
  window.addEventListener('keydown', listen, true);
  await user.keyboard(keys);
  window.removeEventListener('keydown', listen, true);
  if (!pressed) throw new Error(`No z keydown for ${keys}`);
  return !pressed.defaultPrevented;
}

function fakeUndo(log: string[], name: string): FieldUndo {
  return {
    canUndo: true,
    canRedo: false,
    undo: () => log.push(`${name}:undo`),
    redo: () => log.push(`${name}:redo`),
  };
}

describe('Field undo and redo', () => {
  it('UIC-FIELD-5.2 applies undo and redo chords to the focused field only', async () => {
    const user = userEvent.setup();
    render(<TwoFields />);
    const fruit = screen.getByRole('textbox', { name: 'Fruit' });
    const city = screen.getByRole('textbox', { name: 'City' });
    await user.type(fruit, 's');
    await user.type(city, 'x');
    await user.click(fruit);
    await user.keyboard('{Control>}z{/Control}');
    expect(fruit).toHaveValue('Fig');
    expect(city).toHaveValue('Oslox');
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(fruit).toHaveValue('Figs');
    await user.keyboard('{Meta>}z{/Meta}');
    expect(fruit).toHaveValue('Fig');
    await user.keyboard('{Control>}y{/Control}');
    expect(fruit).toHaveValue('Figs');
    expect(city).toHaveValue('Oslox');
    // On a Cyrillic layout the Z and Y keys type я and н.
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event types a key by its US layout and cannot press a Cyrillic letter on its key
    fireEvent.keyDown(fruit, { key: 'я', code: 'KeyZ', ctrlKey: true });
    expect(fruit).toHaveValue('Fig');
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event types a key by its US layout and cannot press a Cyrillic letter on its key
    fireEvent.keyDown(fruit, { key: 'н', code: 'KeyY', ctrlKey: true });
    expect(fruit).toHaveValue('Figs');
  });

  it('UIC-FIELD-5.2 puts the caret at the change it undoes or redoes, not at the end', async () => {
    const user = userEvent.setup();
    render(<TextField label="Note" options={{ defaultValue: 'First line' }} />);
    const note = screen.getByRole<HTMLInputElement>('textbox', { name: 'Note' });
    await user.type(note, 'XY', { initialSelectionStart: 5, initialSelectionEnd: 5 });
    expect(note).toHaveValue('FirstXY line');
    await user.keyboard('{Control>}z{/Control}');
    expect(note).toHaveValue('FirstX line');
    expect([note.selectionStart, note.selectionEnd]).toEqual([6, 6]);
    await user.keyboard('{Control>}y{/Control}');
    expect(note).toHaveValue('FirstXY line');
    expect([note.selectionStart, note.selectionEnd]).toEqual([7, 7]);
    await user.keyboard('{Control>}z{/Control}');
    await user.keyboard('Q');
    expect(note).toHaveValue('FirstXQ line');
  });

  it('UIC-FIELD-5.2 undoes in a control that holds no caret', async () => {
    const user = userEvent.setup();
    render(<LibraryTextField label="Mail" type="email" defaultValue="a@example.org" />);
    const mail = screen.getByRole<HTMLInputElement>('textbox', { name: 'Mail' });
    await user.type(mail, 'x');
    await user.keyboard('{Control>}z{/Control}');
    expect(mail).toHaveValue('a@example.org');
  });

  it('UIC-FIELD-5.2 leaves a chord pressed in a field nested in it to that field', async () => {
    const user = userEvent.setup();
    render(
      <TextField
        label="Fruit"
        options={{ defaultValue: 'Fig' }}
        description={<TextField label="Note" options={{ defaultValue: '' }} />}
      />,
    );
    const fruit = screen.getByRole('textbox', { name: 'Fruit' });
    const note = screen.getByRole('textbox', { name: 'Note' });
    await user.type(fruit, 's');
    await user.click(note);
    expect(await pressUnhandled(user, '{Control>}z{/Control}')).toBe(true);
    expect(fruit).toHaveValue('Figs');
    await user.type(note, 'x');
    await user.keyboard('{Control>}z{/Control}');
    expect(note).toHaveValue('');
    expect(fruit).toHaveValue('Figs');
  });

  it('UIC-FIELD-5.2 leaves chords it cannot apply to the browser and other handlers', async () => {
    const user = userEvent.setup();
    render(<TwoFields />);
    const fruit = screen.getByRole('textbox', { name: 'Fruit' });
    await user.click(fruit);
    expect(await pressUnhandled(user, '{Control>}z{/Control}')).toBe(true);
    await user.keyboard('s');
    expect(fruit).toHaveValue('Figs');
    expect(await pressUnhandled(user, '{Control>}{Alt>}z{/Alt}{/Control}')).toBe(true);
    expect(fruit).toHaveValue('Figs');
    expect(await pressUnhandled(user, 'z')).toBe(true);
    expect(fruit).toHaveValue('Figsz');
    const handled = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true });
    handled.preventDefault();
    fruit.dispatchEvent(handled);
    expect(fruit).toHaveValue('Figsz');
    expect(await pressUnhandled(user, '{Control>}z{/Control}')).toBe(false);
    expect(fruit).toHaveValue('Fig');
    // An input method composing in the control owns its keys.
    await user.keyboard('s');
    for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
      // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing or a key code on a keydown
      const isUnhandled = fireEvent.keyDown(fruit, {
        key: 'z',
        code: 'KeyZ',
        ctrlKey: true,
        ...composing,
      });
      expect(isUnhandled).toBe(true);
    }
    expect(fruit).toHaveValue('Figs');
  });

  it('UIC-FIELD-5.2 ignores chords pressed in the menu the field opened', async () => {
    const user = userEvent.setup();
    render(
      <FieldMenus>
        <TwoFields />
      </FieldMenus>,
    );
    const fruit = screen.getByRole('textbox', { name: 'Fruit' });
    await user.type(fruit, 's');
    await user.keyboard('{Shift>}{F10}{/Shift}');
    const item = await screen.findByRole('menuitem', { name: 'Reset' });
    const menu = screen.getByRole('menu');
    expect(menu).toContainElement(item);
    expect(menu.contains(document.activeElement)).toBe(true);
    await user.keyboard('{Control>}z{/Control}');
    expect(fruit).toHaveValue('Figs');
  });

  it('UIC-FIELD-5.3 finds the undo of the nearest field for a host shortcut handler', async () => {
    const user = userEvent.setup();
    render(
      <>
        <TwoFields />
        <p>Outside</p>
      </>,
    );
    const fruit = screen.getByRole('textbox', { name: 'Fruit' });
    const city = screen.getByRole('textbox', { name: 'City' });
    await user.type(fruit, 's');
    await user.type(city, 'x');
    expect(getFieldUndo(screen.queryByText('Outside'))).toBeNull();
    expect(getFieldUndo(null)).toBeNull();
    const undo = getFieldUndo(document.activeElement);
    expect(undo?.canUndo).toBe(true);
    expect(undo?.canRedo).toBe(false);
    act(() => undo?.undo());
    expect(city).toHaveValue('Oslo');
    expect(fruit).toHaveValue('Figs');
    expect(getFieldUndo(screen.getByText('City'))?.canRedo).toBe(true);
    act(() => getFieldUndo(city)?.redo());
    expect(city).toHaveValue('Oslox');
    expect(fruit).toHaveValue('Figs');
  });

  it("UIC-FIELD-5.3 registers one handle for the field's life, which follows its latest history", async () => {
    const user = userEvent.setup();
    render(<TwoFields />);
    const fruit = screen.getByRole('textbox', { name: 'Fruit' });
    const handle = getFieldUndo(fruit);
    expect(handle?.canUndo).toBe(false);
    await user.type(fruit, 'sh');
    expect(getFieldUndo(fruit)).toBe(handle);
    expect(handle?.canUndo).toBe(true);
    act(() => handle?.undo());
    expect(fruit).toHaveValue('Figs');
    expect(handle?.canRedo).toBe(true);
  });

  it('UIC-FIELD-5.3 resolves the nearest registered root among nested elements', () => {
    const outer = document.createElement('div');
    const inner = document.createElement('div');
    const leaf = document.createElement('span');
    outer.append(inner);
    inner.append(leaf);
    const log: string[] = [];
    const stopOuter = registerFieldUndo(outer, fakeUndo(log, 'outer'));
    const stopInner = registerFieldUndo(inner, fakeUndo(log, 'inner'));
    getFieldUndo(leaf)?.undo();
    expect(log).toEqual(['inner:undo']);
    stopInner();
    getFieldUndo(leaf)?.redo();
    expect(log).toEqual(['inner:undo', 'outer:redo']);
    stopOuter();
    expect(getFieldUndo(leaf)).toBeNull();
  });

  it('UIC-FIELD-5.4 removes an unmounted field and keeps a later registration of an element', () => {
    const { unmount } = render(<TwoFields />);
    const fruit = screen.getByRole('textbox', { name: 'Fruit' });
    expect(getFieldUndo(fruit)).not.toBeNull();
    unmount();
    expect(getFieldUndo(fruit)).toBeNull();

    const root = document.createElement('div');
    const log: string[] = [];
    const stopFirst = registerFieldUndo(root, fakeUndo(log, 'first'));
    const stopSecond = registerFieldUndo(root, fakeUndo(log, 'second'));
    stopFirst();
    getFieldUndo(root)?.undo();
    expect(log).toEqual(['second:undo']);
    stopSecond();
    expect(getFieldUndo(root)).toBeNull();
  });
});
