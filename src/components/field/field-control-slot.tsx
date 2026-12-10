'use client';

import type { ReactNode, Ref } from 'react';
import { FieldFormOwnerContext } from './field-form-owner.js';
import { type FieldChangeLayout, fieldHooks as hooks } from './field-parts.js';
import { FieldChangeLayoutContext, FieldRestoreContext } from './field-previous-value.js';
import { FieldRestoreEntriesContext } from './field-restore-entries.js';
import { FieldRestorePlaceContext, type useFieldRestore } from './field-restore-place.js';

interface FieldControlSlotProps {
  slotRef: Ref<HTMLDivElement>;
  changeLayout: FieldChangeLayout | undefined;
  showRestoreButton: boolean | undefined;
  form: string | undefined;
  restore: ReturnType<typeof useFieldRestore>;
  /** The control. */
  children: ReactNode;
}

/**
 * The control slot: the control, with what its own parts read from the field (its change layout,
 * restore buttons, restore place and menu entries, and form), then the field's restore button
 * unless the control took it into its own frame (UIC-FIELD-4.1).
 */
export function FieldControlSlot({
  slotRef,
  changeLayout = 'inline',
  showRestoreButton = false,
  form,
  restore,
  children,
}: FieldControlSlotProps) {
  return (
    <div {...hooks.slot('control')} ref={slotRef}>
      <FieldChangeLayoutContext value={changeLayout}>
        <FieldRestoreContext value={showRestoreButton}>
          <FieldRestoreEntriesContext value={restore.register}>
            <FieldRestorePlaceContext value={restore.place}>
              <FieldFormOwnerContext value={form}>{children}</FieldFormOwnerContext>
            </FieldRestorePlaceContext>
          </FieldRestoreEntriesContext>
        </FieldRestoreContext>
      </FieldChangeLayoutContext>
      {restore.isClaimed ? null : restore.place.button}
    </div>
  );
}
