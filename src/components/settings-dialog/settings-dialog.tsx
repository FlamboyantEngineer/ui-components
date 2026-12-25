'use client';

import type { ReactNode } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { OpenStateProps } from '../../core/events.js';
import type { CallbackResult, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, viewStrings } from '../../core/strings/index.js';
import { AlertDialog, Dialog, type DialogSize } from '../dialog/dialog.js';
import { settingsDialogHooks as hooks } from './settings-hooks.js';
import { SettingsRefusalContext, useSettingsRefusal } from './settings-refusal.js';
import { findOpenedPage } from './settings-tree.js';
import { SettingsView, type SettingsViewProps } from './settings-view.js';
import { useSettingsDraft } from './use-settings-draft.js';

/** `immediate` passes every change on at once; `save` keeps a draft until Save. */
export type SettingsApplyMode = 'immediate' | 'save';

export interface SettingsDialogProps<V extends object>
  extends
    Omit<
      SettingsViewProps<V>,
      'ref' | 'aria-label' | 'aria-labelledby' | 'aria-describedby' | 'aria-details'
    >,
    OpenStateProps,
    RefProps<HTMLDivElement> {
  /** The dialog's heading. Defaults to the provider's `settings` string. */
  title?: ReactNode;
  /** Defaults to `xl`. */
  size?: DialogSize | undefined;
  /** Defaults to `immediate`. */
  applyMode?: SettingsApplyMode | undefined;
  /**
   * Receives the draft on Save in `save` mode; a returned promise keeps Save pending. Rejecting
   * with a `createSettingsError` error keeps the dialog open on the section it names, with its
   * message there.
   */
  onSave?: ((values: V) => CallbackResult) | undefined;
}

/** Asks before a save-mode dialog with unsaved changes closes. */
function DiscardConfirmation({
  isOpen,
  onOpenChange,
  onDiscard,
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onDiscard: () => void;
}) {
  const common = useText(commonStrings);
  return (
    <AlertDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      tone="danger"
      title={common.unsavedChanges}
      description={common.discardBeforeLeaving}
      cancelAction={{ label: common.stay }}
      primaryAction={{
        label: common.discard,
        onPress: (close) => {
          close();
          onDiscard();
        },
      }}
    />
  );
}

/**
 * Settings in a dialog: a `SettingsView` with a close button, or, in `save` mode, a draft with
 * Cancel and Save that asks before throwing unsaved changes away.
 */
export function SettingsDialog<V extends object>({
  isOpen,
  defaultOpen,
  onOpenChange,
  title,
  size = 'xl',
  applyMode = 'immediate',
  onSave,
  values,
  onValuesChange,
  className,
  id,
  ref,
  ...viewProps
}: SettingsDialogProps<V>) {
  const strings = useText(viewStrings);
  const common = useText(commonStrings);
  const [open, setOpen] = useControllableState(isOpen, defaultOpen ?? false, onOpenChange);
  const draft = useSettingsDraft(values, open);
  const isSave = applyMode === 'save';
  const isDirty = isSave && draft.isDirty;
  const refusal = useSettingsRefusal({
    isOpen: open,
    opening: draft.opening,
    hasPage: (section) => findOpenedPage(viewProps.sections, section) !== undefined,
  });
  const finish = () => {
    draft.reset();
    setOpen(false);
  };
  const requestClose = () => (isDirty ? draft.setAsking(true) : finish());
  return (
    <>
      <Dialog
        id={id}
        ref={ref}
        {...hooks.root({ className, props: viewProps, data: { applyMode, dirty: isDirty } })}
        title={title ?? strings.settings}
        size={size}
        bodyLayout="column"
        isOpen={open}
        onOpenChange={(next) => (next ? setOpen(true) : requestClose())}
        showCloseButton={!isSave}
        isOutsideDismissDisabled={isDirty}
        shouldCloseOnEscape={() => {
          if (isDirty) draft.setAsking(true);
          return !isDirty;
        }}
        cancelAction={isSave ? null : undefined}
        secondaryAction={isSave ? { label: common.cancel, onPress: requestClose } : undefined}
        primaryAction={
          isSave
            ? {
                label: common.save,
                isDisabled: !isDirty,
                // What the reader changed meanwhile, or in a later opening, is not saved yet; a
                // refusal shows on its section's page, not in the footer.
                onPress: () =>
                  refusal.save(async () => {
                    if (await draft.save(onSave)) finish();
                  }),
              }
            : undefined
        }
      >
        <SettingsRefusalContext value={refusal.refusal}>
          <SettingsView
            {...viewProps}
            values={isSave ? draft.shown : values}
            onValuesChange={
              isSave ? (next: V) => (refusal.clear(), draft.change(next)) : onValuesChange
            }
          />
        </SettingsRefusalContext>
      </Dialog>
      <DiscardConfirmation
        isOpen={draft.isAsking}
        onOpenChange={draft.setAsking}
        onDiscard={finish}
      />
    </>
  );
}
