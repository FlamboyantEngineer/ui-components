'use client';

import { type ReactNode, useId } from 'react';
import { HelpGlyph, RefreshGlyph } from '../../core/glyphs.js';
import { type ComponentHooks, createHooks } from '../../core/hooks.js';
import type { ControlSize, Density } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, fieldStrings } from '../../core/strings/index.js';
import { joinIds } from '../../utils/join-ids.js';
import type { SlotRef } from '../../utils/slot-registry.js';
import { Button } from '../button/button.js';
import { TextMatch } from '../text-match/text-match.js';
import type { FieldMessageDisplay } from './field-message-tooltip.js';
import type { FieldSeverity, FieldState, FieldValidation } from './field-state.js';

/**
 * How much room a field keeps for what its states add: `default` keeps a line for the message and a
 * place for the restore button while it has neither, so its neighbours never move; `compact` keeps
 * neither, for dense filter, tool and action rows.
 */
export type FieldDensity = Extract<Density, 'default' | 'compact'>;

/**
 * Where a dirty field's control shows the value its edit replaced: `inline`, before the current
 * value on its row, for dense rows; `stacked`, on its own line above the current value, so a long
 * previous value never squeezes the control; `hidden`, nowhere, leaving the dirty state, the
 * restore button and the menu's Reset.
 */
export type FieldChangeLayout = 'inline' | 'stacked' | 'hidden';

export type FieldLabelLayout =
  'control-label' | 'label-control' | 'label-colon-control' | 'control-only' | 'responsive';

/** The id, name, description and state attributes a field gives its control. */
export interface FieldControlProps {
  id: string;
  /** Publishes the control element to the field, which focuses it after a restore. */
  ref: SlotRef;
  /** The label text, in the `control-only` layout, which draws no label element. */
  'aria-label': string | undefined;
  'aria-labelledby': string | undefined;
  'aria-describedby': string | undefined;
  'aria-errormessage': string | undefined;
  'aria-invalid': true | undefined;
  'aria-required': true | undefined;
  readOnly: boolean;
  disabled: boolean;
}

export const fieldHooks = createHooks(
  'field',
  [
    'label',
    'required',
    'colon',
    'control',
    'help',
    'help-tooltip',
    'retry',
    'decoration',
    'description',
    'message',
    'message-tooltip',
  ],
  { root: 'field', label: 'field-label', description: 'field-description', message: 'field-error' },
);

const controlSizes: readonly ControlSize[] = ['xs', 'sm', 'md', 'lg'];

/** The size of a button inside or beside a control of `size`: one step smaller, never below `xs`. */
export function toInnerControlSize(size: ControlSize): ControlSize {
  return controlSizes[Math.max(0, controlSizes.indexOf(size) - 1)] ?? 'xs';
}

interface FieldIds {
  control: string;
  label: string;
  description: string;
  decoration: string;
  message: string;
  help: string;
}

/** Ids for the field's parts, derived from the caller's `id` or a generated one. */
export function useFieldIds(id: string | undefined): FieldIds {
  const generated = useId();
  const base = id ?? generated;
  return {
    control: `${base}-control`,
    label: `${base}-label`,
    description: `${base}-description`,
    decoration: `${base}-decoration`,
    message: `${base}-message`,
    help: `${base}-help`,
  };
}

/**
 * The control's props: it is named by the label element, or by `label` when the layout draws none,
 * and described by the parts the field renders.
 */
export function toFieldControlProps(
  state: FieldState<unknown>,
  ids: FieldIds,
  parts: {
    ref: SlotRef;
    label: string | undefined;
    hasDescription: boolean;
    hasDecoration: boolean;
    /** The help has no button to describe, so it describes the control. */
    hasHelp?: boolean | undefined;
  },
): FieldControlProps {
  const { status, message } = state.validation;
  const isInvalid = status === 'invalid';
  return {
    id: ids.control,
    ref: parts.ref,
    'aria-label': parts.label,
    'aria-labelledby': parts.label === undefined ? ids.label : undefined,
    'aria-describedby': joinIds(
      parts.hasDescription && ids.description,
      parts.hasDecoration && ids.decoration,
      parts.hasHelp === true && ids.help,
      Boolean(message) && ids.message,
    ),
    'aria-errormessage': isInvalid ? ids.message : undefined,
    'aria-invalid': isInvalid || undefined,
    'aria-required': state.isRequired || undefined,
    readOnly: state.isReadOnly,
    disabled: state.isDisabled,
  };
}

export function FieldLabel({
  ids,
  label,
  layout,
  isRequired,
  focusControl,
}: {
  ids: FieldIds;
  label: string;
  layout: FieldLabelLayout;
  isRequired: boolean;
  focusControl: () => void;
}) {
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  return (
    <label
      {...fieldHooks.slot('label')}
      id={ids.label}
      htmlFor={ids.control}
      // The browser focuses a native control itself, but not a group, such as a date's segments.
      onClick={(event) => {
        if (event.currentTarget.control === null) focusControl();
      }}
    >
      <TextMatch>{label}</TextMatch>
      {isRequired ? (
        <span {...fieldHooks.slot('required')} aria-hidden="true">
          *
        </span>
      ) : null}
      {layout === 'label-colon-control' ? (
        <span {...fieldHooks.slot('colon')} aria-hidden="true">
          {strings.labelColon}
        </span>
      ) : null}
    </label>
  );
}

export function severityOf({ status }: FieldValidation): FieldSeverity | null {
  if (status === 'invalid') return 'error';
  return status === 'warning' ? 'warning' : null;
}

/**
 * The message region. It stays in the document so assistive technology announces new messages.
 * A control that draws its own parts passes its `hooks`, whose `message` slot it gets.
 */
export function FieldMessage({
  id,
  validation,
  hooks = fieldHooks,
  children,
}: {
  id: string;
  validation: FieldValidation;
  hooks?: ComponentHooks<'message'> | undefined;
  children: ReactNode;
}) {
  return (
    <div
      {...hooks.slot('message', { severity: severityOf(validation) })}
      id={id}
      aria-live="polite"
      aria-atomic="true"
    >
      {validation.message ? children : null}
    </div>
  );
}

/** Offers the failed check again without editing the value. */
export function FieldRetry({
  label,
  size,
  onRetry,
}: {
  label: string;
  size: ControlSize;
  onRetry: () => void;
}) {
  const strings = useText(fieldStrings);
  return (
    <Button
      icon={RefreshGlyph}
      size={size}
      label={strings.retryValidation(label)}
      className={fieldHooks.slotClass('retry')}
      preventFocusOnPress
      onPress={onRetry}
    />
  );
}

/** The help button: its tooltip shows the help, which also describes the button while closed. */
export function FieldHelp({
  id,
  label,
  size,
  children,
}: {
  id: string;
  label: string;
  size: ControlSize;
  children: ReactNode;
}) {
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  return (
    <>
      <Button
        icon={HelpGlyph}
        size={size}
        label={strings.fieldHelp(label)}
        tooltip={children}
        className={fieldHooks.slotClass('help')}
        aria-describedby={id}
      />
      <span id={id} hidden>
        {children}
      </span>
    </>
  );
}

/** What the root publishes: its layout, and its states from the field state and its focus. */
export function toFieldData(
  layout: {
    labelLayout: FieldLabelLayout;
    size: ControlSize;
    density: FieldDensity | undefined;
    changeLayout: FieldChangeLayout | undefined;
    messageDisplay: FieldMessageDisplay | undefined;
    showRestoreButton: boolean | undefined;
  },
  state: FieldState<unknown>,
  focused: boolean,
) {
  const { showRestoreButton, ...rest } = layout;
  return {
    ...rest,
    restoreButton: showRestoreButton === true,
    density: layout.density ?? 'default',
    changeLayout: layout.changeLayout ?? 'inline',
    messageDisplay: layout.messageDisplay ?? 'inline',
    focused,
    validation: state.validation.status,
    dirty: state.isDirty,
    required: state.isRequired,
    readonly: state.isReadOnly,
    disabled: state.isDisabled,
    touched: state.isTouched,
    filled: !state.isEmpty,
  };
}
