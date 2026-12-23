import type { CSSProperties } from 'react';

/**
 * For a box whose content takes the box's own measured width: the content adds nothing to the width
 * the box asks for, as in a chart or a virtualized collection. Otherwise a flex item or a `1fr` track around it, which is never narrower than
 * its content, keeps the widest size it ever measured.
 */
export const containedWidth: CSSProperties = { contain: 'inline-size' };
