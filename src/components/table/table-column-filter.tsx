'use client';

import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FilterGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import {
  CheckboxContext,
  CheckboxFieldContext,
  DialogTrigger,
  Provider,
} from '../../primitives/index.js';
import { containsFocus } from '../../utils/focus-target.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { listTabbables } from '../../utils/tabbable.js';
import { Button } from '../button/button.js';
import { Dialog } from '../dialog/dialog.js';
import { EmptyState } from '../empty-state/empty-state.js';
import { InlineError } from '../inline-error/inline-error.js';
import type { TableColumnFilterProps, TableFilterField } from './table-filter-field.js';
import { tableHooks as hooks } from './table-hooks.js';
import type { TableRow } from './table-rows.js';

type FilterField = typeof TableFilterField;

/** The filter fields once their code has loaded, so that every later dialog holds its field at once. */
let loadedField: FilterField | null = null;

/** Loads the fields, code only an opened filter needs; a failed load is tried again at the next call. */
async function loadField(): Promise<FilterField> {
  const module = await import('./table-filter-field.js');
  loadedField = module.TableFilterField;
  return loadedField;
}

/** Loads the fields once the pointer enters or focus reaches the filter button, ahead of its press. */
function useLoadOnIntent(buttonRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const button = buttonRef.current;
    if (!button || loadedField) return undefined;
    // The dialog tries a failed load again and shows its failure.
    const prepare = () => void loadField().catch(() => {});
    button.addEventListener('pointerenter', prepare, { once: true });
    button.addEventListener('focus', prepare, { once: true });
    return () => {
      button.removeEventListener('pointerenter', prepare);
      button.removeEventListener('focus', prepare);
    };
  }, [buttonRef]);
}

/**
 * The column's filter field or, until its code has loaded, a loading notice that holds the dialog's
 * focus and hands it to the field, unless the reader moved it on.
 */
function LoadedFilterField<T extends TableRow>({
  noticeRef,
  ...props
}: TableColumnFilterProps<T> & { noticeRef: RefObject<HTMLDivElement | null> }) {
  const strings = useText(commonStrings, contentStrings);
  const [Field, setField] = useState<FilterField | null>(() => loadedField);
  const [hasFailed, setFailed] = useState(false);
  // Where the field appears, noted while the notice it replaces still holds focus.
  const handover = useRef<HTMLElement | null>(null);
  const load = useCallback(
    () =>
      loadField().then(
        (field) => {
          const notice = noticeRef.current;
          if (notice && containsFocus(notice)) handover.current = notice.parentElement;
          setField(() => field);
        },
        () => setFailed(true),
      ),
    [noticeRef],
  );
  useEffect(() => {
    if (!Field) void load();
  }, [Field, load]);
  useLayoutEffect(() => {
    if (!Field || !handover.current) return;
    const [first] = listTabbables(handover.current);
    handover.current = null;
    first?.focus();
  }, [Field]);
  if (Field) return <Field {...props} />;
  return (
    <div ref={noticeRef} tabIndex={-1}>
      {hasFailed ? (
        <InlineError onRetry={load}>{strings.actionFailed}</InlineError>
      ) : (
        <EmptyState variant="loading" size="sm" description={strings.loading} />
      )}
    </div>
  );
}

/**
 * Keeps focus on a header's filter button once its dialog has returned focus there: the grid
 * takes that focus for the header cell around the button, which is one step before it (so Enter
 * would sort). The grid's move is answered once, within two frames of the dialog closing; any
 * other focus move ends the watch.
 */
function keepFocusOnButton(button: HTMLElement | null) {
  const cell = button?.closest('[role="columnheader"]');
  if (!button || !cell) return;
  const view = getOwnerWindow(button);
  let frame = 0;
  const stop = () => {
    view.cancelAnimationFrame(frame);
    view.document.removeEventListener('focusin', onFocusIn, true);
  };
  function onFocusIn(event: FocusEvent) {
    if (event.target === button) return;
    stop();
    if (event.target === cell) button?.focus();
  }
  view.document.addEventListener('focusin', onFocusIn, true);
  frame = view.requestAnimationFrame(() => {
    frame = view.requestAnimationFrame(stop);
  });
}

/**
 * A column header's filter button, which opens a popover holding the field of the column's filter
 * type and a button that clears it. The rows follow each change as it is made.
 */
export function TableColumnFilter<T extends TableRow>(props: TableColumnFilterProps<T>) {
  const strings = useText(commonStrings, contentStrings);
  const title = strings.filterLabel(props.label);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  useLoadOnIntent(buttonRef);
  return (
    <DialogTrigger
      onOpenChange={(isOpen) => {
        if (!isOpen) keepFocusOnButton(buttonRef.current);
      }}
    >
      <Button
        ref={buttonRef}
        icon={FilterGlyph}
        label={title}
        size="xs"
        excludeFromTabOrder
        className={hooks.slotClass('column-filter')}
      />
      <Dialog
        title={title}
        placement="bottom start"
        size="sm"
        initialFocus={noticeRef}
        className={hooks.slotClass('column-filter-dialog')}
        actions={
          <Button variant="ghost" size="sm" onPress={() => props.onChange(null)}>
            {strings.clearFilter}
          </Button>
        }
      >
        {/* The header row slots its select-all checkbox; checkboxes in the dialog are free. */}
        <Provider
          values={[
            [CheckboxContext, null],
            [CheckboxFieldContext, null],
          ]}
        >
          <LoadedFilterField {...props} noticeRef={noticeRef} />
        </Provider>
      </Dialog>
    </DialogTrigger>
  );
}
