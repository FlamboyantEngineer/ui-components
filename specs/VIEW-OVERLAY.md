# View Overlay

Controls, notes and cards over a view that is drawn on, such as a canvas, a 3D view, a map or a picture, that keep clear of one another. An overlay is framed as the [floating toolbar](FLOATING-TOOLBAR.md) is; a `ToolCard` is a card over the view that stays open while a tool is in use. The [View Overlay lab](../labs/view-overlay.html) shows overlays at every anchor, a toolbar, notes, tool cards and a banner over a view.

## UIC-VIEW-OVERLAY-1 - Placement

### UIC-VIEW-OVERLAY-1.1 - View and layer

`ViewOverlay` shall render a `ui-view-overlay` root that takes `id`, `className` and a `ref`, holding its `children`, the view, in `ui-view-overlay__view`, and over it `ui-view-overlay__layer` with nine `ui-view-overlay__cell`s, one for each anchor (`top-start`, `top`, `top-end`, `start`, `center`, `end`, `bottom-start`, `bottom`, `bottom-end`), each publishing its anchor as `data-anchor`. The overlays in `overlays` render, through portals, into the cell of their anchor; they keep the context of the component that rendered them.

Implementation: `src/components/view-overlay/view-overlay.tsx`, `src/components/view-overlay/view-overlay-anchors.ts`, `src/components/view-overlay/view-overlay-hooks.ts`, `src/components/view-overlay/index.ts`, `src/index.ts`
Verification: `src/components/view-overlay/view-overlay.test.tsx`

### UIC-VIEW-OVERLAY-1.2 - Overlay

`ViewOverlayItem` shall render a `ui-view-overlay__item` at its `anchor` (`top-start` by default), taking `id`, `className` and a `ref`: a group named by `label`, or with `isToolbar` a toolbar named by it, one tab stop whose arrow keys walk its controls. It publishes `data-framed` unless `isFramed` is false, and `data-toolbar` with `isToolbar`. The reference stylesheet frames it as a raised panel with a border, the radius, the shadow and 2 by 4 pixels of padding, its controls 2 pixels apart and wrapping in a narrow view, and it is as wide as its content up to the view.

Implementation: `src/components/view-overlay/view-overlay.tsx`, `labs/reference/view-overlay.css`
Verification: `src/components/view-overlay/view-overlay.test.tsx`, `e2e/view-overlay.spec.ts`

## UIC-VIEW-OVERLAY-2 - Keeping clear

### UIC-VIEW-OVERLAY-2.1 - Cells

The reference stylesheet shall lay the view and the layer over one another and the cells out in three columns and three rows, 10 pixels inside the view's edges and 6 pixels apart: the middle column as wide as its overlays and the two side columns sharing the rest equally, so the middle stays centred, and the top and bottom rows as tall as their overlays and the middle row the rest, so that no overlay lies on another, a note in a corner stands beside the controls in the middle of its edge. Overlays of one anchor stand one under the other, 6 pixels apart, in the order they render, at the cell's own edge: the corners at their corner, the sides in the middle of their side. An overlay never grows past its cell, and the layer lets the pointer through to the view beside the overlays, while an overlay takes every press on it.

Implementation: `labs/reference/view-overlay.css`
Verification: `e2e/view-overlay.spec.ts`

## UIC-VIEW-OVERLAY-3 - Tool card

### UIC-VIEW-OVERLAY-3.1 - Card

`ToolCard` shall render a `ui-tool-card` group named by its `title`, at its `anchor` (`top-end` by default), that takes `id`, `className` and a `ref`. Its `ui-tool-card__header` holds the title in `ui-tool-card__title` and, unless `isClosable` is false, a close button (`ui-tool-card__close`) named by the provider's `close` string and described by the title, which calls `onClose`; the caller stops showing the card. Its content is in `ui-tool-card__body`. The card takes no focus as it opens and leaves Escape to the tool.

Implementation: `src/components/view-overlay/tool-card.tsx`, `src/components/view-overlay/view-overlay-hooks.ts`
Verification: `src/components/view-overlay/view-overlay.test.tsx`

### UIC-VIEW-OVERLAY-3.2 - Look

The reference stylesheet shall draw the card 240 pixels wide, raised with a border, the radius and the shadow, the title strong on one line cut with an ellipsis over a line, and the content in 6 pixel steps under it. It is as tall as its content up to its cell, keeping 96 pixels for the content, which scrolls under the title past that.

Implementation: `labs/reference/view-overlay.css`
Verification: `e2e/view-overlay.spec.ts`

## Hooks

| Hook                     | Kind      | Values                                                                                          | Description                                 |
| ------------------------ | --------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `ui-view-overlay`        | root      |                                                                                                 | The view with its overlays.                 |
| `ui-view-overlay__view`  | slot      |                                                                                                 | Holds the view.                             |
| `ui-view-overlay__layer` | slot      |                                                                                                 | The layer of cells over the view.           |
| `ui-view-overlay__cell`  | slot      |                                                                                                 | The place of one anchor.                    |
| `data-anchor`            | attribute | `top-start`, `top`, `top-end`, `start`, `center`, `end`, `bottom-start`, `bottom`, `bottom-end` | On a cell: its anchor.                      |
| `ui-view-overlay__item`  | slot      |                                                                                                 | One overlay.                                |
| `data-framed`            | attribute | `true`                                                                                          | On an overlay: drawn as a raised panel.     |
| `data-toolbar`           | attribute | `true`                                                                                          | On an overlay: its content is a toolbar.    |
| `ui-tool-card`           | root      |                                                                                                 | A tool card, a group named by its title.    |
| `ui-tool-card__header`   | slot      |                                                                                                 | The title and the close button.             |
| `ui-tool-card__title`    | slot      |                                                                                                 | The title, on one line.                     |
| `ui-tool-card__close`    | slot      |                                                                                                 | The close button (also `ui-button`).        |
| `ui-tool-card__body`     | slot      |                                                                                                 | The content, which scrolls under the title. |
