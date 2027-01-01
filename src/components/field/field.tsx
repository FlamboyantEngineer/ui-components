'use client';

import { type ReactNode, type Ref, type RefObject, use, useRef, useState } from 'react';
import type { BaseProps, ControlSize, RefProps } from '../../core/props.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { createSlotRegistry } from '../../utils/slot-registry.js';
import { type FieldSlots, useFieldBehaviour } from './field-behaviour.js';
import { FieldControlSlot } from './field-control-slot.js';
import type { FieldControlHandle } from './field-form.js';
import { FieldHelpParts } from './field-help.js';
import { FieldMenuTargetContext } from './field-menu-context.js';
import { type FieldMessageDisplay, FieldMessageTooltip } from './field-message-tooltip.js';
import {
  type FieldChangeLayout,
  type FieldControlProps,
  type FieldDensity,
  fieldHooks as hooks,
  FieldLabel,
  type FieldLabelLayout,
  FieldMessage,
  FieldRetry,
  toFieldControlProps,
  toFieldData,
  toInnerControlSize,
  useFieldIds,
} from './field-parts.js';
import { useFieldRestore } from './field-restore-place.js';
import type { FieldIssue, FieldState, FieldValidation } from './field-state.js';

export interface FieldProps<T> extends BaseProps, RefProps<HTMLDivElement> {
  /** The field's controller, from `useFieldState`. */
  state: FieldState<T>;
  /** The field's name: the label text, and the accessible name of its control. */
  label: string;
  /** Where the label sits against the control. Defaults to `label-control`. */
  labelLayout?: FieldLabelLayout | undefined;
  /**
   * The control's height on the shared control scale, which sizes the field's type and its
   * buttons with it. Defaults to `md`.
   */
  size?: ControlSize | undefined;
  /**
   * Whether the field keeps room for its message and restore button while it has neither
   * (`default`), or only takes it while it shows them (`compact`), for dense rows.
   */
  density?: FieldDensity | undefined;
  /**
   * Where the control shows the value a dirty field's edit replaced (`FieldPreviousValue`): before
   * the current value (`inline`, the default), on its own line above it (`stacked`), or nowhere
   * (`hidden`), leaving the dirty state, the restore button and the menu's Reset.
   */
  changeLayout?: FieldChangeLayout | undefined;
  /**
   * Where the validation message shows: in a line below the control (`inline`, the default), or in
   * a tooltip against the control while the field is focused or hovered (`tooltip`), which never
   * takes room or moves the layout as the message comes and goes.
   */
  messageDisplay?: FieldMessageDisplay | undefined;
  /** Help text below the control, which describes it. */
  description?: ReactNode;
  /**
   * Help for the control: inline below it, or in a tooltip from a help button after it with
   * `showHelpButton`, and from Help in FieldMenus.
   */
  help?: ReactNode;
  /**
   * Draws a help button after the control that shows the help in a tooltip. Defaults to false:
   * help describes the control and appears inline below it, or in FieldMenus.
   */
  showHelpButton?: boolean | undefined;
  /**
   * Draws a restore button after the control while the field is dirty, which puts the committed
   * value back. Defaults to false. Dirty state and Reset in FieldMenus stay available.
   */
  showRestoreButton?: boolean | undefined;
  /** Badges and other marks the host renders for the field; they describe the control. */
  decoration?: ReactNode;
  /**
   * Renders the message the field shows, from its validation and every issue behind it (each with
   * its `validity`), to word a message per validity state or list every issue. Defaults to the
   * validation's message.
   */
  renderMessage?:
    ((validation: FieldValidation, issues: readonly FieldIssue[]) => ReactNode) | undefined;
  /** The id of the native form every input the field submits belongs to, wherever it sits. */
  form?: string | undefined;
  /** Focuses the control when the field mounts (its first focusable element for a group). */
  autoFocus?: boolean | undefined;
  /** A handle whose `focus()` reveals the field and focuses its control, for an external owner. */
  controlRef?: Ref<FieldControlHandle> | undefined;
  /**
   * Called once focus leaves the field (its control, its buttons and the popovers they open), as
   * an external form controller's blur: moving between a compound control's parts never calls it.
   */
  onLeave?: (() => void) | undefined;
  /**
   * Commits the value once focus leaves the field (its control, its buttons and the popovers they
   * open), for a control that commits on blur: moving to the field's own buttons does not commit.
   */
  commitOnBlur?: boolean | undefined;
  /** Renders the control with the props that name, describe and lock it. */
  children: (control: FieldControlProps) => ReactNode;
}

/** Actions after the control, one size below the field. */
function FieldButtons({
  label,
  size = 'md',
  help,
  showHelpButton = false,
  ids,
  behaviour,
  controlSlot,
  state,
}: Pick<FieldProps<unknown>, 'label' | 'size' | 'help' | 'showHelpButton'> & {
  ids: ReturnType<typeof useFieldIds>;
  behaviour: ReturnType<typeof useFieldBehaviour>;
  controlSlot: RefObject<Element | null>;
  state: FieldState<unknown>;
}) {
  const button = { label, size: toInnerControlSize(size) };
  const retry = state.retryValidation;
  return (
    <>
      {retry && state.validation.status === 'invalid' && !state.isDisabled && !state.isReadOnly ? (
        <FieldRetry
          {...button}
          onRetry={() => {
            behaviour.focusControl();
            retry();
          }}
        />
      ) : null}
      {isEmptyNode(help) ? null : (
        <FieldHelpParts
          {...button}
          help={{ id: ids.help, content: help }}
          showButton={showHelpButton}
          isDisabled={state.isDisabled}
          tooltip={behaviour.help}
          controlSlot={controlSlot}
          getRoot={behaviour.getRoot}
        />
      )}
    </>
  );
}

/** The parts after the control's row: the decoration, the description and the message. */
function FieldNotes({
  ids,
  state,
  decoration,
  description,
  renderMessage,
  tooltip,
}: {
  ids: ReturnType<typeof useFieldIds>;
  state: FieldState<unknown>;
  decoration: ReactNode;
  description: ReactNode;
  renderMessage: FieldProps<unknown>['renderMessage'];
  tooltip: { isOpen: boolean; anchor: RefObject<Element | null> } | null;
}) {
  const message = renderMessage
    ? renderMessage(state.validation, state.issues)
    : state.validation.message;
  return (
    <>
      {isEmptyNode(decoration) ? null : (
        <div {...hooks.slot('decoration')} id={ids.decoration}>
          {decoration}
        </div>
      )}
      {isEmptyNode(description) ? null : (
        <div {...hooks.slot('description')} id={ids.description}>
          {description}
        </div>
      )}
      <FieldMessage id={ids.message} validation={state.validation}>
        {message}
      </FieldMessage>
      {tooltip ? (
        <FieldMessageTooltip
          isOpen={tooltip.isOpen}
          anchor={tooltip.anchor}
          validation={state.validation}
        >
          {message}
        </FieldMessageTooltip>
      ) : null}
    </>
  );
}

/**
 * Lays out a field around its control: the label, the control, the restore and help buttons,
 * the host's decoration, the description and the validation message. It gives the control its ids
 * and ARIA, applies undo and redo chords pressed inside it, registers its undo for `getFieldUndo`
 * and takes part in an enclosing form.
 */
export function Field<T>({
  state,
  label,
  labelLayout = 'label-control',
  size = 'md',
  density,
  changeLayout,
  messageDisplay = 'inline',
  description,
  help,
  showHelpButton,
  showRestoreButton,
  decoration,
  renderMessage,
  autoFocus,
  controlRef,
  onLeave,
  commitOnBlur = false,
  form,
  children,
  className,
  id,
  ref,
  ...rest
}: FieldProps<T>) {
  const renderTarget = use(FieldMenuTargetContext);
  const ids = useFieldIds(id);
  const [slots] = useState<FieldSlots>(() => createSlotRegistry());
  const restore = useFieldRestore({ label, size, showRestoreButton, state, slots });
  const behaviour = useFieldBehaviour(state, slots, {
    label,
    commitOnBlur,
    autoFocus,
    messageDisplay,
    ref,
    controlRef,
    onLeave,
    form,
    hasHelp: !isEmptyNode(help),
  });
  const controlSlot = useRef<HTMLDivElement>(null);
  const hasLabel = labelLayout !== 'control-only';
  const control = toFieldControlProps(state, ids, {
    ref: slots.ref('control'),
    label: hasLabel ? undefined : label,
    hasDescription: !isEmptyNode(description),
    hasDecoration: !isEmptyNode(decoration),
    hasHelp: !showHelpButton && !isEmptyNode(help),
  });
  const labelElement = hasLabel ? (
    <FieldLabel
      {...{ ids, label, focusControl: behaviour.focusControl }}
      layout={labelLayout}
      isRequired={state.isRequired}
    />
  ) : null;
  const layout = { labelLayout, size, density, changeLayout, messageDisplay };
  const data = toFieldData({ ...layout, showRestoreButton }, state, behaviour.isFocused);
  const tooltip =
    messageDisplay === 'tooltip' ? { isOpen: behaviour.isTooltipOpen, anchor: controlSlot } : null;
  const root = (
    <div {...hooks.root({ className, props: rest, data })} {...behaviour.rootProps} id={id}>
      {labelLayout === 'control-label' ? null : labelElement}
      <FieldControlSlot
        slotRef={controlSlot}
        {...{ changeLayout, showRestoreButton, form, restore }}
      >
        {children(control)}
      </FieldControlSlot>
      {labelLayout === 'control-label' ? labelElement : null}
      <FieldButtons
        {...{ label, size, help, showHelpButton, ids, behaviour, controlSlot, state }}
      />
      <FieldNotes {...{ ids, state, decoration, description, renderMessage, tooltip }} />
    </div>
  );
  if (!renderTarget) return root;
  const { onHelp, focusControl } = behaviour;
  return renderTarget({ state, label, onHelp, focusControl, children: root });
}

export { toAriaControlProps, toEditorControlProps } from './aria-control-props.js';
export { commitOnLeave } from './field-commit.js';
export type {
  FieldControl,
  FieldControlOptions,
  FieldEnterKeyHint,
  FieldInputMode,
  FieldInputProps,
  FieldLayoutProps,
  FieldTextInputProps,
} from './field-control.js';
export { toSpellCheckAttribute, useFieldControl } from './field-control.js';
export { findFormById, useFieldFormOwner } from './field-form-owner.js';
export { FieldFormValue } from './field-form-value.js';
export { type FieldMenuCommand, FieldMenuCommandsContext } from './field-menu-context.js';
export type { FieldMessageDisplay } from './field-message-tooltip.js';
export type {
  FieldChangeLayout,
  FieldControlProps,
  FieldDensity,
  FieldLabelLayout,
} from './field-parts.js';
export { FieldMessage, toInnerControlSize } from './field-parts.js';
export {
  PickerLoadFailed,
  PickerOptionContent,
  PickerOptionRow,
  PickerSwatch,
  usePickerEmptyContent,
  usePickerPopoverStyle,
} from './field-picker.js';
export type { PickerItem, PickerOption, PickerSection } from './field-picker-items.js';
export { flattenPickerItems, isPickerSection, pickerListLayout } from './field-picker-items.js';
export { PickerItems, PickerListBox } from './field-picker-list.js';
export { usePickerVirtualized } from './field-picker-virtualized.js';
export type { FieldPreviousValueProps } from './field-previous-value.js';
export { FieldPreviousValue } from './field-previous-value.js';
export type { FieldRestoreButtonProps } from './field-restore-button.js';
export { FieldRestoreButton } from './field-restore-button.js';
export { FieldRestorePlace } from './field-restore-place.js';
export type { FieldRegistration, FieldScope } from './field-scope.js';
export {
  FieldScopeContext,
  useFieldScope,
  usePausedScope,
  useReadOnlyScope,
  useRevealScope,
  useScopedDisabled,
  useScopedLock,
  useScopedPause,
  useScopedReadOnly,
} from './field-scope.js';
export type {
  FieldAsyncValidate,
  FieldErrorSource,
  FieldIssue,
  FieldIssues,
  FieldSeverity,
  FieldState,
  FieldStateOptions,
  FieldStatus,
  FieldValidation,
  FieldValidationBehavior,
  FieldValidationErrors,
  FieldValidationMode,
  FieldValidity,
  FieldValueContract,
} from './field-state.js';
export { useFieldState } from './field-state.js';
export type { FieldUndo } from './field-undo.js';
export { getFieldUndo, handleDraftUndo } from './field-undo.js';
export { resolveFieldValidation, toIssueList } from './field-validation.js';
export { isFieldValueEqual } from './field-value.js';
export { FieldValueTrigger } from './field-value-trigger.js';
export type { FieldsetProps } from './fieldset.js';
export { Fieldset } from './fieldset.js';
export type { StringRuleMessages, StringRules } from './string-rules.js';
export { countCodePoints, validateString } from './string-rules.js';
