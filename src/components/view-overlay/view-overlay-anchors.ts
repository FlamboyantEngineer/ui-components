// The anchors of a view overlay (UIC-VIEW-OVERLAY-1.1).

/** Where an overlay stands over its view: a corner, the middle of a side, or the middle. */
export type ViewOverlayAnchor =
  | 'top-start'
  | 'top'
  | 'top-end'
  | 'start'
  | 'center'
  | 'end'
  | 'bottom-start'
  | 'bottom'
  | 'bottom-end';

/** The anchors in the order their cells are laid out, row by row. */
export const viewOverlayAnchors: readonly ViewOverlayAnchor[] = [
  'top-start',
  'top',
  'top-end',
  'start',
  'center',
  'end',
  'bottom-start',
  'bottom',
  'bottom-end',
];
