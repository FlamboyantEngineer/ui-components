// A small dot in a tone that marks the state of the thing it sits on (UIC-STATUS-DOT-1).

import type { BaseProps, RefProps, Tone } from '../../core/props.js';
import { statusDotHooks as hooks } from './status-dot-hooks.js';

export interface StatusDotProps extends BaseProps, RefProps<HTMLSpanElement> {
  /** The tone the dot is filled with. Defaults to `info`. */
  tone?: Tone | undefined;
  /** What the dot says, such as "Unsaved changes": its name, and its tooltip on hover. */
  description: string;
  /**
   * The words are read elsewhere, as part of the description of the tab or row it sits on: the
   * dot itself is then hidden from assistive technology.
   */
  isDescribedElsewhere?: boolean | undefined;
}

/**
 * A dot in a tone's fill that a widget draws on what it is about, such as a tab with unsaved
 * changes (UIC-STATUS-DOT-1). It never stands without its words: they name it, or the widget it
 * sits on reads them in its description.
 */
export function StatusDot(props: StatusDotProps) {
  const { tone = 'info', description, isDescribedElsewhere = false, className, id, ref } = props;
  const named = isDescribedElsewhere
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': description };
  return (
    <span
      {...hooks.root({ className, props, data: { tone } })}
      {...named}
      ref={ref}
      id={id}
      title={description}
    />
  );
}
