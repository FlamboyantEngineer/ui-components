import type { CSSProperties } from 'react';

/**
 * For a box whose content takes the box's own measured width: the content adds nothing to the width
 * the box asks for, as in a chart or a virtualized collection. Otherwise a flex item or a `1fr` track around it, which is never narrower than
 * its content, keeps the widest size it ever measured.
 */
export const containedWidth: CSSProperties = { contain: 'inline-size' };

/**
 * The same for a virtualized tree or list, which asks for a width of its own where the box around
 * it takes one from its content, such as a popover: without one the rows would be as wide as the
 * rest of that content, or not drawn at all.
 */
export const containedListWidth: CSSProperties = {
  contain: 'inline-size',
  containIntrinsicInlineSize: '240px',
};
