import { createHooks } from '../../core/hooks.js';
import { type LayoutContainmentProps, resolveContainment } from '../layout/layout.js';

/** The styling hooks of a split view, shared by its fixed and resizable forms. */
export const splitViewHooks = createHooks('split-view', ['pane'], {
  root: 'resizable-panel-group',
  pane: 'resizable-panel',
});

/**
 * A split's containment hooks and whether it draws its own frame (`data-bordered`, published at
 * its default too).
 */
export function resolveSplitFrame({
  isBordered,
  ...containment
}: LayoutContainmentProps & { isBordered: boolean }) {
  return {
    ...resolveContainment(containment, { fill: true, clip: true }),
    bordered: isBordered ? 'true' : 'false',
  };
}
