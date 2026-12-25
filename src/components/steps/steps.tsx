'use client';

import type { ReactNode } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { CheckGlyph, ErrorGlyph, MinusGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, Density, Key, Orientation, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { Button as AriaButton, useNumberFormatter } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { toFocusHolder, useFocusHandover } from '../../utils/use-focus-handover.js';
import { Icon, type IconSource, toIconProps } from '../icon/icon.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';

/** Where a step stands: done, being worked on, not reached, failed or passed over. */
export type StepsStatus = 'complete' | 'current' | 'upcoming' | 'error' | 'skipped';

/**
 * A step's outcome, which overrides the one read from its place: `currentKey` alone makes a step
 * current, so the current step can be `error` but never is set current by its item.
 */
export type StepsItemStatus = Exclude<StepsStatus, 'current'>;

/** `compact` drops descriptions and shows only the current step's label. */
export type StepsDensity = Extract<Density, 'default' | 'compact'>;

export interface StepsItem {
  /** Identifies the step for `currentKey` and `onAction`. */
  id: Key;
  /** The step's name. */
  label: ReactNode;
  /** A line under the label. */
  description?: ReactNode;
  /**
   * Drawn in the marker instead of the step's number while the step is upcoming or current. A
   * complete, failed or skipped step shows its status glyph instead, so its status stays visible.
   */
  icon?: IconSource;
  /**
   * Overrides the status read from the step's place before or after `currentKey`. The step at
   * `currentKey` is current whatever its status says, except `error`: a failed current step reads
   * as both.
   */
  status?: StepsItemStatus | undefined;
  /** Marks the step as one the reader may skip. */
  isOptional?: boolean | undefined;
  /** Keeps the step from being pressed. */
  isDisabled?: boolean | undefined;
}

export interface StepsProps extends BaseProps, AriaLabellingProps, RefProps<HTMLOListElement> {
  /** The steps, in order. */
  items: readonly StepsItem[];
  /** Every step is complete, with no current step. Defaults to false. */
  isComplete?: boolean | undefined;
  /** The step being worked on. */
  currentKey?: Key | null | undefined;
  /** How the steps run. Defaults to `horizontal`. */
  orientation?: Orientation | undefined;
  /** Defaults to `default`. */
  density?: StepsDensity | undefined;
  /** Makes steps already reached pressable, and receives the `id` of the step pressed. */
  onAction?: ((id: Key) => void) | undefined;
  /** Keeps every step from being pressed. */
  isDisabled?: boolean | undefined;
}

interface StepProps {
  item: StepsItem;
  index: number;
  status: StepsStatus;
  isCurrent: boolean;
  isLast: boolean;
  isCompact: boolean;
  isComplete: boolean;
  isDisabled: boolean;
  onAction: ((id: Key) => void) | undefined;
}

const hooks = createHooks('steps', [
  'item',
  'step',
  'marker',
  'text',
  'label',
  'optional',
  'description',
  'connector',
]);

const statusGlyphs: Partial<Record<StepsStatus, typeof CheckGlyph>> = {
  complete: CheckGlyph,
  error: ErrorGlyph,
  skipped: MinusGlyph,
};

/** The status of the step at `index`: its own, else read from where it sits against the current one. */
function resolveStepStatus(item: StepsItem, index: number, currentIndex: number): StepsStatus {
  if (index === currentIndex) return item.status === 'error' ? 'error' : 'current';
  if (item.status) return item.status;
  return currentIndex === -1 || index > currentIndex ? 'upcoming' : 'complete';
}

/** The decorative marker: a glyph for a settled step, else the step's own icon or its number. */
function StepMarker({
  status,
  index,
  icon,
}: {
  status: StepsStatus;
  index: number;
  icon: IconSource;
}) {
  const format = useNumberFormatter();
  const glyph = statusGlyphs[status] ?? null;
  const content = glyph ? (
    <Icon icon={glyph} size="sm" />
  ) : icon ? (
    <Icon {...toIconProps(icon)} size="sm" />
  ) : (
    format.format(index + 1)
  );
  return (
    <span {...hooks.slot('marker')} aria-hidden="true">
      {content}
    </span>
  );
}

/** The label with the status words assistive technology reads after it, then the extra lines. */
function StepText({ item, status, isCurrent, isCompact, isComplete, isLast }: StepProps) {
  const strings = useText(commonStrings, contentStrings);
  const settled = status === 'complete' || status === 'error' || status === 'skipped';
  const label = (
    <span {...hooks.slot('label')}>
      {item.label}
      {settled ? (
        <>
          {' '}
          <VisuallyHidden>{strings.stepStatus(status)}</VisuallyHidden>
        </>
      ) : null}
    </span>
  );
  return (
    <span {...hooks.slot('text')}>
      {isCompact && !isCurrent ? (
        <>
          <VisuallyHidden>{label}</VisuallyHidden>
          {isComplete && isLast ? strings.stepStatus('complete') : null}
        </>
      ) : (
        label
      )}
      {item.isOptional && !isCompact ? (
        <>
          {' '}
          <span {...hooks.slot('optional')}>{strings.optional}</span>
        </>
      ) : null}
      {isCompact || isEmptyNode(item.description) ? null : (
        <>
          {' '}
          <span {...hooks.slot('description')}>{item.description}</span>
        </>
      )}
    </span>
  );
}

function Step(props: StepProps) {
  const { item, index, status, isCurrent, isLast, isDisabled, onAction } = props;
  const content = (
    <>
      <StepMarker status={status} index={index} icon={item.icon} />
      <StepText {...props} />
    </>
  );
  // The pressed step becomes the current one, which is text; its item holds the focus instead.
  const buttonRef = useFocusHandover<HTMLButtonElement>(toFocusHolder);
  const canPress = Boolean(onAction) && !isCurrent && status !== 'upcoming';
  return (
    <li
      {...hooks.slot('item', { status, current: isCurrent, disabled: isDisabled })}
      aria-current={isCurrent ? 'step' : undefined}
    >
      {canPress ? (
        <AriaButton
          ref={buttonRef}
          className={hooks.slotClass('step')}
          isDisabled={isDisabled}
          onPress={() => onAction?.(item.id)}
        >
          {content}
        </AriaButton>
      ) : (
        <span {...hooks.slot('step')}>{content}</span>
      )}
      {isLast ? null : <span {...hooks.slot('connector')} aria-hidden="true" />}
    </li>
  );
}

/**
 * An ordered list of the steps of a task with where each one stands, the current one marked with
 * `aria-current="step"`. Steps already reached can be pressed to return to them.
 */
export function Steps({
  items,
  currentKey = null,
  isComplete = false,
  orientation = 'horizontal',
  density = 'default',
  onAction,
  isDisabled = false,
  className,
  ...rest
}: StepsProps) {
  const strings = useText(commonStrings, contentStrings);
  const currentIndex = items.findIndex((item) => item.id === currentKey);
  const named = rest['aria-label'] !== undefined || rest['aria-labelledby'] !== undefined;
  return (
    <ol
      aria-label={named ? undefined : strings.steps}
      {...rest}
      {...hooks.root({
        className,
        props: rest,
        data: { orientation, density, complete: isComplete },
      })}
    >
      {items.map((item, index) => (
        <Step
          key={toKeyIdentity(item.id)}
          item={item}
          index={index}
          status={isComplete ? 'complete' : resolveStepStatus(item, index, currentIndex)}
          isCurrent={!isComplete && index === currentIndex}
          isComplete={isComplete}
          isLast={index === items.length - 1}
          isCompact={density === 'compact'}
          isDisabled={isDisabled || Boolean(item.isDisabled)}
          onAction={onAction}
        />
      ))}
    </ol>
  );
}
