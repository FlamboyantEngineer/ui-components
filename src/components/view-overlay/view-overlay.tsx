'use client';

// Controls, notes and cards over a view that is drawn on, such as a canvas, a map or a picture,
// that keep clear of one another (UIC-VIEW-OVERLAY-1, UIC-VIEW-OVERLAY-2).

import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BaseProps, RefProps } from '../../core/props.js';
import { Toolbar } from '../../primitives/index.js';
import { type ViewOverlayAnchor, viewOverlayAnchors } from './view-overlay-anchors.js';
import { viewOverlayHooks as hooks } from './view-overlay-hooks.js';

type Cells = Partial<Record<ViewOverlayAnchor, HTMLElement>>;

const CellsContext = createContext<Cells | undefined>(undefined);

export interface ViewOverlayProps extends BaseProps, RefProps<HTMLDivElement> {
  /** The view: a canvas, a map, a picture, drawn under the overlays and filling the root. */
  children: ReactNode;
  /** The overlays: `ViewOverlayItem`s and `ToolCard`s, in order of precedence. */
  overlays?: ReactNode;
}

/**
 * A view with overlays over it (UIC-VIEW-OVERLAY-1). The root holds the view and, over it, a layer
 * with a cell at each of nine anchors; each overlay goes to the cell of its anchor, those of one
 * anchor one under the other in the order they render, so no two overlap. The layer lets the
 * pointer through to the view beside its overlays.
 */
export function ViewOverlay(props: ViewOverlayProps) {
  const { children, overlays, className, id, ref } = props;
  const [cells, setCells] = useState<Cells>({});
  // One stable ref per cell: a new one each render would let React detach and attach it again.
  const holdCell = useMemo(
    () =>
      Object.fromEntries(
        viewOverlayAnchors.map((anchor) => [
          anchor,
          (element: HTMLElement | null) => {
            setCells((current) => {
              const held = element ?? undefined;
              return current[anchor] === held ? current : { ...current, [anchor]: held };
            });
          },
        ]),
      ),
    [],
  );
  return (
    <div {...hooks.root({ className, props })} ref={ref} id={id}>
      <div {...hooks.slot('view')}>{children}</div>
      <div {...hooks.slot('layer')}>
        {viewOverlayAnchors.map((anchor) => (
          <div key={anchor} {...hooks.slot('cell', { anchor })} ref={holdCell[anchor]} />
        ))}
      </div>
      <CellsContext value={cells}>{overlays}</CellsContext>
    </div>
  );
}

/** Renders `content` into the cell of `anchor` of the view overlay around it, once it is there. */
export function InViewOverlayCell({
  anchor,
  children,
}: {
  anchor: ViewOverlayAnchor;
  children: ReactNode;
}) {
  const cells = useContext(CellsContext);
  const cell = cells?.[anchor];
  return cell ? createPortal(children, cell) : null;
}

export interface ViewOverlayItemProps extends BaseProps, RefProps<HTMLDivElement> {
  /** Where it stands. Defaults to `top-start`. */
  anchor?: ViewOverlayAnchor | undefined;
  /** Names the overlay as a group, or as a toolbar with `isToolbar`. */
  label?: string | undefined;
  /** A raised panel with a border and a shadow. Defaults to true. */
  isFramed?: boolean | undefined;
  /** Its content is a row of controls: a toolbar, one tab stop whose arrows walk its controls. */
  isToolbar?: boolean | undefined;
  children: ReactNode;
}

/**
 * One overlay of a `ViewOverlay` (UIC-VIEW-OVERLAY-1.2): a group, or with `isToolbar` a toolbar,
 * at its anchor, as wide as its content up to the view.
 */
export function ViewOverlayItem(props: ViewOverlayItemProps) {
  const {
    anchor = 'top-start',
    label,
    isFramed = true,
    isToolbar = false,
    children,
    className,
    id,
    ref,
  } = props;
  const hookProps = hooks.slot('item', { framed: isFramed, toolbar: isToolbar }, className);
  const item = isToolbar ? (
    <div ref={ref} id={id} {...hookProps}>
      <Toolbar aria-label={label}>{children}</Toolbar>
    </div>
  ) : (
    <div {...hookProps} ref={ref} id={id} role="group" aria-label={label}>
      {children}
    </div>
  );
  return <InViewOverlayCell anchor={anchor}>{item}</InViewOverlayCell>;
}
