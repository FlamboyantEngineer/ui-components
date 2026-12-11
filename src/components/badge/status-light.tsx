'use client';

import type { ReactNode } from 'react';
import { createHooks } from '../../core/hooks.js';
import type {
  BaseProps,
  NativeProps,
  PresenceStatus,
  RefProps,
  Size,
  Tone,
} from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';

export type StatusLightSize = Extract<Size, 'sm' | 'md' | 'lg'>;

export interface StatusLightProps
  extends BaseProps, RefProps<HTMLSpanElement>, Pick<NativeProps<'span'>, 'aria-label'> {
  /** The visible label. Defaults to the presence label of `status`, if any. */
  children?: ReactNode;
  /** The status's tone. Defaults to `neutral`. */
  tone?: Tone | undefined;
  /** A presence state, published for the stylesheet and labelled from the provider's strings. */
  status?: PresenceStatus | undefined;
  /** Dot and text size. Defaults to `md`. */
  size?: StatusLightSize | undefined;
  /** The status is still in progress, such as a deployment running; the stylesheet may pulse the dot. */
  isPending?: boolean | undefined;
}

const hooks = createHooks('status-light', ['dot', 'label']);

/**
 * A colored dot beside a short label that names a status, such as a service state or a person's
 * presence. Without a visible label it is an image named by `aria-label`, or decorative.
 */
export function StatusLight({
  children,
  tone = 'neutral',
  status,
  size = 'md',
  isPending = false,
  className,
  'aria-label': ariaLabel,
  ...rest
}: StatusLightProps) {
  const strings = useText(commonStrings);
  const presenceLabel = status && !ariaLabel ? strings.presenceStatus(status) : undefined;
  const label = isEmptyNode(children) ? presenceLabel : children;
  const data = { tone, size, status, pending: isPending };
  const name = label === undefined && ariaLabel ? ariaLabel : undefined;
  return (
    <span
      {...rest}
      {...hooks.root({ className, data })}
      role={name ? 'img' : undefined}
      aria-label={name}
      aria-hidden={label === undefined && !name ? true : undefined}
    >
      <span {...hooks.slot('dot')} aria-hidden="true" />
      {label === undefined ? null : <span {...hooks.slot('label')}>{label}</span>}
    </span>
  );
}
