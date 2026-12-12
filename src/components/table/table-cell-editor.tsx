'use client';

import {
  type FocusEvent,
  type KeyboardEvent,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Input, TableStateContext } from '../../primitives/index.js';
import { isFocused } from '../../utils/composed-focus.js';
import { stopConsumedEscape } from '../../utils/consumed-escape.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isDate } from '../../utils/is-date.js';
import { formatCellText, readCellText } from './table-cell-writes.js';
import { getColumnText } from './table-columns.js';
import { tableHooks as hooks } from './table-hooks.js';
import {
  getCellValue,
  isTextValue,
  type TableCellEditor,
  type TableCellValue,
  type TableColumn,
  type TableRow,
} from './table-rows.js';
import type { CellEditing } from './use-cell-editing.js';

/**
 * The text a cell's editor starts with: the cell's text or number, `true` or `false`, or a date's
 * ISO form. An untouched editor closes without parsing the text or reporting a change.
 */
function formatEditorText(value: TableCellValue): string {
  if (isTextValue(value) || typeof value === 'boolean') return String(value);
  if (isDate(value)) return formatCellText(value);
  return '';
}

interface TableCellEditorViewProps<T> {
  row: T;
  column: TableColumn<T>;
  editing: Pick<CellEditing<T>, 'commit' | 'cancel' | 'release' | 'dismiss' | 'attach'>;
}

interface DefaultEditorProps {
  initialText: string;
  label: string;
  onSubmit: (text: string, restoreFocus: boolean) => string | null;
  onCancel: () => void;
}

/** Hands the arrow keys, Home, End and type-ahead to the editor while it is open. */
function useKeyboardNavigationLock() {
  const state = useContext(TableStateContext);
  useLayoutEffect(() => {
    state?.setKeyboardNavigationDisabled(true);
    return () => state?.setKeyboardNavigationDisabled(false);
  }, [state]);
}

/**
 * Tells the table the editor is open, and tracks the element of the editor that holds focus.
 * React's focus events reach the editor's wrapper from a popup it drew outside the cell too, so
 * the table can return focus to the cell from there when the editor leaves (UIC-TABLE-11.3).
 */
function useEditorSession(attach: (ownsFocus: () => boolean) => () => void) {
  const focused = useRef<Element | null>(null);
  // A callback held by a custom editor belongs to this opening only. Invalidate it
  // synchronously on commit or cancel, and when an edit is revoked by unmounting.
  const open = useRef(true);
  useLayoutEffect(() => {
    open.current = true;
    const detach = attach(() => isFocused(focused.current));
    return () => {
      open.current = false;
      detach();
    };
  }, [attach]);
  const close = (action: () => void) => {
    if (!open.current) return;
    open.current = false;
    action();
  };
  const focusProps = {
    onFocus: (event: FocusEvent<HTMLElement>) => {
      focused.current = event.target;
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (focused.current === event.target) focused.current = null;
    },
  };
  return { focusProps, close, isOpen: () => open.current };
}

/** Ends the edit of an Escape key, keeping the key from the grid. */
function handleEscape(event: KeyboardEvent, cancel: () => void): void {
  if (event.key !== 'Escape') return;
  // An editor that handled the Escape itself (closing its own popover, say) keeps the edit open.
  if (stopConsumedEscape(event)) return;
  // An input method's Escape cancels its candidate, not the edit, and stays inside the editor.
  if (isComposingKey(event.nativeEvent)) {
    event.stopPropagation();
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  cancel();
}

/**
 * A text input that commits on Enter and when focus leaves it, and cancels on Escape. A value the
 * column refuses keeps the editor open with its message; leaving then drops the text.
 */
function DefaultCellEditor(props: DefaultEditorProps) {
  const { label, initialText, onSubmit, onCancel } = props;
  // A pristine editor follows incoming row updates. Only the reader's draft is local.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? initialText;
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Input
        {...hooks.slot('editor', { invalid: error !== null })}
        aria-label={label}
        aria-invalid={error !== null || undefined}
        value={text}
        autoFocus
        onChange={(event) =>
          setDraft(event.target.value === initialText ? null : event.target.value)
        }
        onKeyDown={(event) => {
          // Enter confirms an input method's candidate, not the edit.
          if (event.key === 'Enter' && !isComposingKey(event.nativeEvent)) {
            event.preventDefault();
            setError(onSubmit(text, true));
          }
          handleEscape(event, onCancel);
        }}
        onBlur={() => onSubmit(text, false)}
      />
      {error === null ? null : (
        <span {...hooks.slot('editor-message')} role="alert">
          {error}
        </span>
      )}
    </>
  );
}

/**
 * The editor of the cell being edited: the column's own editor, or a text input. Escape cancels;
 * while it is open the grid's arrow-key navigation is off so the editor keeps its keys.
 */
export function TableCellEditorView<T extends TableRow>({
  row,
  column,
  editing,
}: TableCellEditorViewProps<T>) {
  useKeyboardNavigationLock();
  const { focusProps, close, isOpen } = useEditorSession(editing.attach);
  const value = getCellValue(row, column);
  const label = getColumnText(column);
  const cancel = () => close(editing.cancel);
  const finish = (next: TableCellValue, restoreFocus: boolean) => {
    const apply = restoreFocus ? editing.commit : editing.release;
    close(() => apply({ row, columnId: column.id, value: next }));
  };
  if (column.renderEditor) {
    const editor: TableCellEditor = {
      value,
      label,
      commit: (next) => {
        if (!isOpen()) return null;
        const message = column.validateValue?.(next, row) ?? null;
        if (message === null) finish(next, true);
        return message;
      },
      cancel,
    };
    return (
      <span {...focusProps} onKeyDown={(event) => handleEscape(event, cancel)}>
        {column.renderEditor(row, editor)}
      </span>
    );
  }
  const initialText = formatEditorText(value);
  const submit = (text: string, restoreFocus: boolean) => {
    if (!isOpen()) return null;
    if (text === initialText) {
      close(restoreFocus ? editing.cancel : editing.dismiss);
      return null;
    }
    const reading = readCellText(row, column, text);
    if (reading.error === null) finish(reading.value, restoreFocus);
    else if (!restoreFocus) close(editing.dismiss);
    return reading.error;
  };
  return (
    <DefaultCellEditor
      initialText={initialText}
      label={label}
      onSubmit={submit}
      onCancel={cancel}
    />
  );
}
