'use client';

import {
  type ChangeEvent,
  type ClipboardEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { createHooks } from '../../core/hooks.js';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  fieldStrings,
  tableStrings,
} from '../../core/strings/index.js';
import { Group, Input } from '../../primitives/index.js';
import { clamp } from '../../utils/clamp.js';
import { containsFocus } from '../../utils/focus-target.js';
import { isComposingInput } from '../../utils/is-composing-key.js';
import { mergeRefs } from '../../utils/merge-props.js';
import { createSlotRegistry, type SlotRegistry } from '../../utils/slot-registry.js';
import {
  type FieldControlProps,
  type FieldEnterKeyHint,
  FieldFormValue,
  type FieldState,
  toAriaControlProps,
} from '../field/field.js';
import { handleCellKey, useTabbableCell, useWholeSelection } from './pin-cell-keys.js';
import {
  filterPinCharacters,
  findActivePinCell,
  isPinCodeComplete,
  isTypingPinEdit,
  type PinInputEdit,
  type PinInputType,
  readEnteredText,
  writePinCharacters,
} from './pin-value.js';

/** A code's length and the characters its cells take. */
interface PinCodeShape {
  length: number;
  type: PinInputType;
}

/** How the cells look and what they take. */
interface PinCellOptions extends PinCodeShape {
  isConcealed: boolean;
  placeholder: string | undefined;
  /** The first cell's autocomplete hint; the others never autocomplete. */
  autoComplete: string;
  enterKeyHint: FieldEnterKeyHint | undefined;
  /** Cell counts after which a decorative separator sits. */
  separators: readonly number[];
}

interface PinInputCellsProps {
  control: FieldControlProps;
  state: FieldState<string>;
  cells: PinCellOptions;
  /** The form name the joined value submits under. */
  name: string | undefined;
  onComplete: ((value: string) => void) | undefined;
}

export const pinInputHooks = createHooks('pin-input', ['group', 'cell', 'separator'], {
  root: 'input-otp',
  group: 'input-otp-group',
  cell: 'input-otp-slot',
  separator: 'input-otp-separator',
});

const hooks = pinInputHooks;

type CellSlots = SlotRegistry<'group' | 'cell' | 'separator'>;

/**
 * What the field gives every cell, as native attributes on a plain input: its description and its
 * states. The group around the cells takes the field's name and states (`toAriaControlProps`).
 */
function toCellControlProps(control: FieldControlProps) {
  return {
    'aria-describedby': control['aria-describedby'],
    'aria-errormessage': control['aria-errormessage'],
    'aria-invalid': control['aria-invalid'],
    'aria-required': control['aria-required'],
    readOnly: control.readOnly,
    disabled: control.disabled,
  };
}

/**
 * Changes the value and moves focus once the new value has rendered, when the tab order and the
 * cell that takes the next character follow it. The caller may render it later (in a transition, or
 * from a store), so the move waits while the old value shows, until a newer edit replaces it or
 * focus leaves the group: a change the caller ignores moves nothing after that. Completion follows
 * the rendered value too: once an edit renders a full code (the caller may cut, filter or change
 * what was typed), the field commits it. `onComplete` receives it only when the code is finished:
 * the edit filled the last empty cell, or brought a whole code at once (a paste, autofill), so
 * overwriting a cell of a full code commits without completing (UIC-PIN-INPUT-2.5). An edit the
 * caller turns into a partial code commits nothing until focus leaves the field.
 */
function useCellWriter(
  state: FieldState<string>,
  options: { slots: CellSlots; cells: PinCodeShape; onComplete: PinInputCellsProps['onComplete'] },
) {
  const { slots, cells, onComplete } = options;
  const pendingFocus = useRef<{
    index: number;
    from: string;
    next: string;
    isWhole: boolean;
    /** The cells rendered since the edit and still showed the old value. */
    isLate: boolean;
  } | null>(null);
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const fullCode = useRef<{ value: string; isFinished: boolean } | null>(null);
  useLayoutEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    const isInside = containsFocus(slots.read('group'));
    if (pending.from === state.value) {
      if (isInside) pending.isLate = true;
      else pendingFocus.current = null;
      return;
    }
    pendingFocus.current = null;
    if (isInside) slots.readAll('cell')[pending.index]?.focus();
    // A late code that differs from what was typed may be the caller's own, which completes nothing.
    const isAnswer = !pending.isLate || state.value === pending.next;
    if (!isAnswer || !isPinCodeComplete(state.value, cells)) return;
    const isFinished = pending.isWhole || !isPinCodeComplete(pending.from, cells);
    fullCode.current = { value: state.value, isFinished };
  });
  // The field takes the rendered value in its own layout effect, which runs after this component's:
  // a commit from there would report the value of the render before.
  // oxlint-disable-next-line @nkzw/require-use-effect-arguments -- the layout effect of any commit may leave a full code.
  useEffect(() => {
    const full = fullCode.current;
    if (!full) return;
    fullCode.current = null;
    state.commit();
    if (full.isFinished) onComplete?.(full.value);
  });
  return (next: string, focusIndex: number, isWhole = false) => {
    if (next === state.value) {
      slots.readAll('cell')[focusIndex]?.focus();
      return;
    }
    pendingFocus.current = { index: focusIndex, from: state.value, next, isWhole, isLate: false };
    state.setValue(next);
    // A caller that ignores the edit renders nothing, and the edit is then late from here on.
    rerender();
  };
}

/**
 * The edits the cells make: `fill` writes entered characters from a cell on (a whole code from the
 * first), `erase` is Backspace (the cell's character, or the one before an empty cell, then focus
 * moves back), and `remove` is a native deletion (Delete, Cut, a deleting input event) that empties
 * a cell: its character goes and the later ones close up, while focus stays on the cell. Locked
 * fields refuse every edit.
 */
function useCellEdits(
  state: FieldState<string>,
  options: { slots: CellSlots; cells: PinCodeShape; onComplete: PinInputCellsProps['onComplete'] },
) {
  const { length, type } = options.cells;
  const write = useCellWriter(state, options);
  const { value } = state;
  const isEditable = !state.isReadOnly && !state.isDisabled;
  const without = (index: number) => value.slice(0, index) + value.slice(index + 1);
  const fill = (
    index: number,
    text: string,
    { base = value, isReplacement = false }: { base?: string; isReplacement?: boolean } = {},
  ) => {
    const characters = filterPinCharacters(text, type);
    if (characters === '' || !isEditable) return;
    const count = characters.length;
    // A whole code replaces the code, whichever cell takes it.
    const start = count >= length ? 0 : index;
    const next = writePinCharacters(base, { index: start, characters, length });
    // A single typed character overwrites one cell, even in a one-cell field. A bulk replacement
    // (paste or autofill) can complete a full code even when it takes only one character.
    write(
      next,
      Math.min(start + count, length - 1),
      count >= length && (isReplacement || count > 1),
    );
  };
  return {
    fill,
    erase: (index: number) => {
      const target = index < value.length ? index : index - 1;
      if (target >= 0) write(without(target), Math.max(index - 1, 0));
    },
    remove: (index: number) => {
      if (isEditable && index < value.length) write(without(index), index);
    },
    clear: () => {
      if (isEditable) write('', 0);
    },
    /** Replaces the whole code with the accepted characters of `text`, from the first cell. */
    replace: (text: string, isReplacement = false) => fill(0, text, { base: '', isReplacement }),
    /** Enter on a full code commits it and completes it. */
    complete: () => {
      if (!isPinCodeComplete(value, options.cells)) return;
      state.commit();
      options.onComplete?.(value);
    },
  };
}

/**
 * A cell's clipboard: a paste fills from the cell. On the whole-code selection, copy, cut and paste
 * act on the whole code, not the focused cell's one.
 */
function toCellClipboardProps(
  whole: {
    isSelected: boolean;
    clear: () => void;
    replace: (text: string, isReplacement: boolean) => void;
  },
  cell: { value: string; isEditable: boolean; fill: (text: string) => void },
) {
  const { value, isEditable } = cell;
  const take = (event: ClipboardEvent<HTMLInputElement>) => {
    if (!whole.isSelected) return false;
    event.preventDefault();
    event.clipboardData.setData('text/plain', value);
    return true;
  };
  return {
    onCopy: take,
    onCut: (event: ClipboardEvent<HTMLInputElement>) => {
      if (take(event) && isEditable) whole.clear();
    },
    onPaste: (event: ClipboardEvent<HTMLInputElement>) => {
      event.preventDefault();
      const text = event.clipboardData.getData('text/plain');
      if (whole.isSelected) whole.replace(text, true);
      else cell.fill(text);
    },
  };
}

/**
 * An input method's provisional text, shown in its cell as typed: it changes no value and moves no
 * focus until the composition ends, when its text is entered once (`fill`); a cancelled composition
 * leaves the cell's own character.
 */
function useCellComposition(fill: (index: number, text: string) => void) {
  const [composing, setComposing] = useState<{ index: number; text: string } | null>(null);
  return {
    textOf: (index: number, value: string) =>
      composing?.index === index ? composing.text : (value[index] ?? ''),
    /** Holds a composing edit's text, and tells whether it held it. */
    compose: (event: ChangeEvent<HTMLInputElement>, index: number) => {
      if (!isComposingInput(event.nativeEvent)) return false;
      setComposing({ index, text: event.target.value });
      return true;
    },
    end: (index: number, text: string) => {
      setComposing(null);
      if (text !== '') fill(index, text);
    },
  };
}

/** The decorative dash before a cell that starts a new group of the code. */
function separatorBefore(index: number, separators: readonly number[]) {
  if (index === 0 || !separators.includes(index)) return null;
  return <span key={`separator-${index}`} {...hooks.slot('separator')} aria-hidden="true" />;
}

/** A code is never spell checked, capitalised or corrected by a mobile keyboard. */
const codeTyping = { spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off' } as const;

/**
 * The cells of a code, one input each, in a group named by the field's label. One cell is in the
 * tab order, and focus never lands past the cell that takes the next character, so the value has
 * no gaps. A hidden input submits the joined value.
 */
export function PinInputCells({ control, state, cells, name, onComplete }: PinInputCellsProps) {
  const { length, type } = cells;
  const strings = useText(commonStrings, contentStrings, fieldStrings, tableStrings);
  const [slots] = useState<CellSlots>(() => createSlotRegistry());
  const firstRef = useMemo(
    () => mergeRefs(control.ref, slots.refAt('cell', 0)),
    [control.ref, slots],
  );
  const { value } = state;
  const active = findActivePinCell(value, length);
  const isEditable = !state.isReadOnly && !state.isDisabled;
  const focusCell = (index: number) => slots.readAll('cell')[clamp(index, 0, active)]?.focus();
  const { fill, remove, ...edits } = useCellEdits(state, { slots, cells, onComplete });
  const composition = useCellComposition(fill);
  const whole = useWholeSelection(edits);
  const keys = { ...edits, value, active, isEditable, focusCell, whole };
  const { tabbable, setFocused, onGroupBlur } = useTabbableCell(active, whole.release);
  const cellControl = toCellControlProps(control);
  const {
    'aria-label': label,
    'aria-labelledby': labelledBy,
    ...field
  } = toAriaControlProps(control);
  return (
    <>
      <Group
        {...hooks.slot('group')}
        ref={slots.ref('group')}
        // A code is written left to right in every script, as in the message it is copied from.
        dir="ltr"
        aria-label={label}
        aria-labelledby={labelledBy}
        isDisabled={field.isDisabled}
        isInvalid={field.isInvalid}
        isReadOnly={field.isReadOnly}
        // The field commits once focus leaves it, so Tab reaches its restore button.
        onBlur={onGroupBlur}
      >
        {Array.from({ length }, (_, index) => [
          separatorBefore(index, cells.separators),
          <Input
            key={`cell-${String(index)}`}
            {...hooks.slot('cell', { filled: index < value.length, selected: whole.isSelected })}
            ref={index === 0 ? firstRef : slots.refAt('cell', index)}
            id={index === 0 ? control.id : undefined}
            type={cells.isConcealed ? 'password' : 'text'}
            inputMode={type === 'numeric' ? 'numeric' : 'text'}
            autoComplete={index === 0 ? cells.autoComplete : 'off'}
            aria-label={strings.characterPosition(index + 1, length)}
            {...cellControl}
            placeholder={cells.placeholder}
            enterKeyHint={cells.enterKeyHint}
            {...codeTyping}
            tabIndex={index === tabbable ? 0 : -1}
            value={composition.textOf(index, value)}
            onChange={(event) => {
              const text = event.target.value;
              if (composition.compose(event, index)) return;
              if (text === '') return remove(index);
              // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- an input element's change event comes from an input event
              const edit = event.nativeEvent as PinInputEdit;
              fill(index, readEnteredText(text, edit), { isReplacement: !isTypingPinEdit(edit) });
            }}
            onCompositionEnd={(event) => composition.end(index, event.data)}
            onPointerDown={whole.release}
            {...toCellClipboardProps(whole, {
              value,
              isEditable,
              fill: (text) => fill(index, text, { isReplacement: true }),
            })}
            onKeyDown={(event) => handleCellKey(event, { ...keys, index })}
            onFocus={(event) => {
              if (index > active) return focusCell(active);
              setFocused(index);
              event.currentTarget.select();
            }}
          />,
        ])}
      </Group>
      <FieldFormValue name={name} value={value} isDisabled={state.isDisabled} />
    </>
  );
}
