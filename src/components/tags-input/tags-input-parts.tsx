'use client';

import {
  type ClipboardEvent,
  type FocusEvent,
  type KeyboardEvent,
  memo,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  fieldStrings,
  historyStrings,
} from '../../core/strings/index.js';
import { Group, Input, type Key, useLocale } from '../../primitives/index.js';
import { readInlineKeys } from '../../utils/arrow-keys.js';
import { isComposingInput, isComposingKey } from '../../utils/is-composing-key.js';
import { isElement, isHTMLElement } from '../../utils/is-element.js';
import { hasCommandModifier } from '../../utils/is-free-edit-key.js';
import { mergeRefs } from '../../utils/merge-props.js';
import { createSlotRegistry, type SlotRegistry } from '../../utils/slot-registry.js';
import { assignOccurrenceKeys, keepKeyedValues, type KeyedValue } from '../../utils/stable-keys.js';
import {
  type FieldControlProps,
  FieldFormValue,
  type FieldState,
  type FieldTextInputProps,
} from '../field/field.js';
import { Tag, TagGroup } from '../tag-group/tag-group.js';
import { type TagEdit, type TagEditing, useTagEditorControl } from './tag-editor.js';
import { tagsInputHooks as hooks } from './tags-input-hooks.js';

/** What the input does with text: type it, enter it as tags, or split a paste. */
interface TagsInputEntry {
  /** The text in the input. */
  text: string;
  /** Takes the input's new text; a delimiter in it adds the text before it as tags. */
  type(text: string): void;
  /** Takes the input's provisional text while an input method composes: no delimiter splits it. */
  compose(text: string): void;
  /** Adds the whole text as tags. */
  enter(text: string): void;
  /** Whether pasted text splits into tags; otherwise it pastes as typed text. */
  splits(text: string): boolean;
  /** Adds the typed text as tags when focus leaves the input for anything but the tags. */
  addOnBlur: boolean;
}

interface TagsInputControlProps {
  control: FieldControlProps;
  state: FieldState<string[]>;
  /** The field's label, which names the tags. */
  label: string;
  entry: TagsInputEntry;
  /** The text-entry attributes the input takes; the field focuses it on mount (`autoFocus`). */
  textInput: Omit<FieldTextInputProps, 'autoFocus'>;
  /** The form name each tag submits under. */
  name: string | undefined;
  /** The tags' editing, when the field lets the reader edit them. */
  editing: TagEditing | null;
}

type TagsInputSlots = SlotRegistry<'group' | 'input'>;

/** The tags' rows, in order. */
function readTagRows(slots: TagsInputSlots): HTMLElement[] {
  return [...(slots.read('group')?.querySelectorAll<HTMLElement>('[role="row"]') ?? [])];
}

/** Whether `target` is a tag's row itself, not a control in it. */
function isTagRow(target: EventTarget): boolean {
  return isElement(target) && target.matches('[role="row"]');
}

/** The keys that move from the input into the tags and from the last tag back, in reading order. */
function useArrowKeys() {
  const { direction } = useLocale();
  const { forward, backward } = readInlineKeys(direction === 'rtl');
  return { towardTags: backward, towardInput: forward };
}

/** Whether the event is `key` alone; with Alt, Control or Meta it is the browser's. */
function isStep(event: KeyboardEvent, key: string): boolean {
  return event.key === key && !hasCommandModifier(event);
}

/**
 * The input's keys (Enter adds, Backspace in an empty input and the arrow key at its start move to
 * the last tag), the last tag's key back to the input, and adding on blur.
 */
function useEntryKeys(entry: TagsInputEntry, slots: TagsInputSlots) {
  const keys = useArrowKeys();
  const focusInput = () => slots.read('input')?.focus();
  const readRows = () => readTagRows(slots);
  const focusLastTag = () => readRows().at(-1)?.focus();
  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isComposingKey(event.nativeEvent)) return;
    const { selectionStart, selectionEnd } = event.currentTarget;
    if (event.key === 'Enter' && entry.text.trim() !== '') {
      event.preventDefault();
      entry.enter(entry.text);
    } else if (event.key === 'Backspace' && entry.text === '') {
      // A key held to clear the text stops here: only a fresh press goes on to the tags.
      if (!event.repeat) focusLastTag();
    } else if (isStep(event, keys.towardTags) && selectionStart === 0 && selectionEnd === 0) {
      event.preventDefault();
      focusLastTag();
    }
  };
  const onTagKeyDownCapture = (event: KeyboardEvent<HTMLElement>) => {
    // A Backspace that repeats on a tag began in the input: a removal returns focus there.
    if (event.key === 'Backspace' && event.repeat && isTagRow(event.target)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    // The tag group wraps from its last tag to its first; here that key returns to the input.
    if (!isStep(event, keys.towardInput) || event.target !== readRows().at(-1)) return;
    event.preventDefault();
    event.stopPropagation();
    focusInput();
  };
  const onBlur = (event: FocusEvent<HTMLInputElement>) => {
    const isInside = slots.read('group')?.contains(event.relatedTarget);
    if (entry.addOnBlur && !isInside && entry.text.trim() !== '') entry.enter(entry.text);
  };
  return { focusInput, onInputKeyDown, onTagKeyDownCapture, onBlur };
}

/**
 * Typing and pasting in the input. An edit that splits into tags leaves less text in the input,
 * which would put the caret at its end; the caret stays in front of the text that followed it.
 */
function useTextEdits(entry: TagsInputEntry, slots: TagsInputSlots) {
  const { text } = entry;
  const waitingTail = useRef<string | null>(null);
  // An edit may leave the text as it was (a delimiter that ends no tag), so each asks for a render.
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useLayoutEffect(() => {
    const tail = waitingTail.current;
    waitingTail.current = null;
    if (tail === null) return;
    const caret = text.endsWith(tail) ? text.length - tail.length : text.length;
    const input = slots.read('input');
    if (isHTMLElement(input, 'input')) input.setSelectionRange(caret, caret);
  });
  const keepCaretBefore = (tail: string) => {
    waitingTail.current = tail;
    rerender();
  };
  /** Takes the input's text as typed. */
  const type = ({ value, selectionEnd }: HTMLInputElement) => {
    if (entry.splits(value)) keepCaretBefore(value.slice(selectionEnd ?? value.length));
    entry.type(value);
  };
  /** Pastes text with a delimiter or line break as tags, in place of the input's selection. */
  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text/plain');
    if (!entry.splits(pasted)) return;
    event.preventDefault();
    const { value, selectionStart, selectionEnd } = event.currentTarget;
    const start = selectionStart ?? value.length;
    const tail = value.slice(selectionEnd ?? start);
    keepCaretBefore(tail);
    entry.enter(value.slice(0, start) + pasted + tail);
  };
  return { type, paste };
}

/**
 * The tags in the library's `TagGroup`. It renders again only when the tags or their state change,
 * not on each keystroke in the input, so typing stays fast with many tags.
 */
const TagsInputTags = /* @__PURE__ */ memo(function TagsInputTags({
  tags,
  label,
  isDisabled,
  onRemove,
  edit,
  renderEditor,
}: {
  tags: ReadonlyArray<KeyedValue<string>>;
  label: string;
  isDisabled: boolean;
  onRemove: ((keys: Set<Key>) => void) | undefined;
  /** The open edit, whose tag shows its editor in place of its label and remove button. */
  edit: TagEdit | null;
  renderEditor: ((edit: TagEdit) => ReactNode) | null;
}) {
  const { emptyValue } = useText(commonStrings, contentStrings, fieldStrings, historyStrings);
  // A blank tag's text is the provider's word for an empty value, for typeahead and React Aria.
  const textOf = (value: string) => (value.trim() === '' ? emptyValue : value);
  // The collection caches each tag's render by its item, so the edited tag gets a new item.
  const items = edit
    ? tags.map((tag, index) => (index === edit.index ? { ...tag, edit } : tag))
    : tags;
  return (
    <TagGroup
      className={hooks.slotClass('tags')}
      aria-label={label}
      items={items}
      dependencies={[emptyValue]}
      onRemove={edit ? undefined : onRemove}
      disabledKeys={isDisabled ? tags.map((tag) => tag.key) : undefined}
    >
      {(tag: KeyedValue<string> & { edit?: TagEdit }) =>
        tag.edit && renderEditor ? (
          <Tag id={tag.key} textValue={textOf(tag.value)}>
            {renderEditor(tag.edit)}
          </Tag>
        ) : (
          <Tag id={tag.key} textValue={textOf(tag.value)}>
            {tag.value}
          </Tag>
        )
      }
    </TagGroup>
  );
});

/**
 * The tags keyed by text and occurrence. A tag whose key and text stay keeps its entry, so adding
 * or removing one tag draws only that tag.
 */
function useKeyedTags(value: readonly string[]): Array<KeyedValue<string>> {
  const [keyed, setKeyed] = useState(() => ({
    value,
    tags: assignOccurrenceKeys(value, (tag) => tag),
  }));
  if (keyed.value === value) return keyed.tags;
  const tags = keepKeyedValues(
    assignOccurrenceKeys(value, (tag) => tag),
    keyed.tags,
  );
  setKeyed({ value, tags });
  return tags;
}

/**
 * The field's control: the tags in the library's `TagGroup`, then the text input, framed as one
 * box, and a hidden input per tag for the form. Removing a tag returns focus to the input.
 */
export function TagsInputControl({
  control,
  state,
  label,
  entry,
  textInput,
  name,
  editing,
}: TagsInputControlProps) {
  const strings = useText(commonStrings, contentStrings, fieldStrings, historyStrings);
  const [slots] = useState<TagsInputSlots>(() => createSlotRegistry());
  const inputRef = useMemo(() => mergeRefs(control.ref, slots.ref('input')), [control.ref, slots]);
  const { focusInput, onInputKeyDown, onTagKeyDownCapture, onBlur } = useEntryKeys(entry, slots);
  const edits = useTextEdits(entry, slots);
  const tags = useKeyedTags(state.value);
  const editor = useTagEditorControl({
    editing,
    readRows: () => readTagRows(slots),
    control,
    onTagKeyDownCapture,
  });
  const isEditable = !state.isReadOnly && !state.isDisabled;
  // oxlint-disable-next-line typescript/unbound-method -- FieldState's members are closures from useFieldState, so they need no `this`.
  const { setValue, commit } = state;
  const remove = useCallback(
    (removed: Set<Key>) => {
      setValue(tags.filter((tag) => !removed.has(tag.key)).map((tag) => tag.value));
      commit();
      slots.read('input')?.focus();
    },
    [tags, setValue, commit, slots],
  );
  return (
    <>
      <Group
        {...hooks.slot('group', { editing: editor.edit !== null })}
        ref={slots.ref('group')}
        role="presentation"
        isDisabled={state.isDisabled}
        isInvalid={control['aria-invalid']}
        isReadOnly={state.isReadOnly}
        onClick={(event) => (event.target === event.currentTarget ? focusInput() : undefined)}
        onKeyDownCapture={editor.onKeyDownCapture}
        onDoubleClick={editor.onDoubleClick}
      >
        {tags.length > 0 ? (
          <TagsInputTags
            tags={tags}
            label={strings.selectedValues(label)}
            isDisabled={state.isDisabled}
            onRemove={isEditable ? remove : undefined}
            edit={editor.edit}
            renderEditor={editor.renderEditor}
          />
        ) : null}
        <Input
          {...control}
          {...hooks.slot('input')}
          ref={inputRef}
          value={entry.text}
          {...textInput}
          // A field that takes no tag does not ask for one.
          placeholder={isEditable ? textInput.placeholder : undefined}
          // Composed text stays as typed until the composition ends, then counts once.
          onChange={(event) =>
            isComposingInput(event.nativeEvent)
              ? entry.compose(event.target.value)
              : edits.type(event.target)
          }
          onCompositionEnd={(event) => edits.type(event.currentTarget)}
          onKeyDown={onInputKeyDown}
          onPaste={edits.paste}
          onBlur={onBlur}
        />
      </Group>
      <FieldFormValue
        name={name}
        value={tags.map((tag) => tag.value)}
        isDisabled={state.isDisabled}
      />
    </>
  );
}
