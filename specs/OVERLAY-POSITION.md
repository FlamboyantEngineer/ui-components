# Overlay Position

React Aria places every overlay of the library. The package has no placement solver of its own: a host places its own panel with a [Popover](POPOVER.md) or with React Aria. This document holds what the overlays share around that placement: the anchor of an overlay opened at a point, the scroll container around an anchor, the calls that keep an open overlay on an anchor that moves, and the named distances and delays.

## UIC-OVERLAY-POSITION-1 - Anchored placement

### UIC-OVERLAY-POSITION-1.1 - Side

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-1.2 - Height constraint

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-1.3 - Alignment

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-1.4 - Viewport and content modes

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-1.5 - Point anchors

A menu opened at the pointer, or at another point of the viewport, shall be placed against a zero-size rect at that point, as one anchored to an element is placed against the element's box.

Implementation: `src/components/context-menu/menu-anchor.ts`
Verification: `src/components/context-menu/menu-anchor.test.tsx`

### UIC-OVERLAY-POSITION-1.6 - Preferred side

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-1.7 - Centre alignment and cross offset

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-1.8 - Available size and anchor point

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-1.9 - Width of an overlay

An overlay is positioned in the document, where a box without a width shrinks to what is left between its place and the edge of the page's first screenful: a word wide on a page scrolled sideways. A host stylesheet shall therefore give every overlay a width beside its `max-width`, `width: max-content` for one that is as wide as its content, as the reference stylesheet gives popovers, hover cards, preview cards and tooltips.

Implementation: `labs/reference/popover.css`, `labs/reference/hover-card.css`, `labs/reference/tooltip.css`
Verification: `e2e/popover.spec.ts`

## UIC-OVERLAY-POSITION-2 - Submenus

### UIC-OVERLAY-POSITION-2.1 - Submenu side

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-2.2 - Submenu direction

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

## UIC-OVERLAY-POSITION-3 - Measuring

### UIC-OVERLAY-POSITION-3.1 - Boundary

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-3.2 - Scroll container

`findOverlayScrollContainer` shall return the nearest ancestor in the rendered tree (through the slot an element is assigned to and out of a shadow root to its host) below the body whose overflow is `auto`, `scroll` or `overlay` and whose content is larger than its box, passing over ancestors for which `skip` returns true, and null when the page is the boundary.

Implementation: `src/utils/find-scroll-container.ts`, `src/utils/rendered-parent.ts`
Verification: `src/utils/find-scroll-container.test.ts`

### UIC-OVERLAY-POSITION-3.3 - Measured geometry

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-3.4 - Geometry equality

Withdrawn.

Implementation: `src/utils/index.ts`
Verification: `src/utils/withdrawn-exports.test.ts`

### UIC-OVERLAY-POSITION-3.5 - Auto-update

`autoUpdateOverlay({ anchor, overlay, update })` shall call `update` at once and then, at most once per animation frame, after any scroll in the anchor's document or in a shadow root that holds the anchor or a slot it is rendered in (a scroll does not leave its shadow tree, so each shadow root the anchor is rendered in is listened to as well), a resize of its window, or a size change of the anchor or of the overlay when one is given, from the timers and observers of the anchor's own window. `everyFrame` also compares the anchor's box every animation frame and calls `update` when it moved; movement and other changes in the same frame share one update. The resize observer's first report of each element, which a browser sends after observing it whether or not it changed, calls `update` only when the element's size differs from its size at the start, so an overlay that opens on a still page is placed once. The returned function removes every listener, observer and pending frame, including when called during an update; later observer reports do nothing.

Implementation: `src/utils/overlay-auto-update.ts`, `src/utils/rendered-parent.ts`
Verification: `src/utils/overlay-auto-update.test.ts`

### UIC-OVERLAY-POSITION-3.6 - Following an anchor with a React Aria overlay

`useFollowAnchor({ anchorRef, isOpen, target })` shall keep an open React Aria overlay on its anchor: after each change `autoUpdateOverlay` reports for the anchor (any scroll in its document, a resize of its window, a size change of the anchor), and when `target` (such as a point's `getTargetRect`) changes, it returns `false` for one render and `true` again as the overlay's `shouldUpdatePosition`, so React Aria measures afresh without closing, remounting or redrawing the overlay. While closed it follows nothing. It is the one follow mechanism of `AnchoredTooltip`, `MenuOverlay` (and so `MenuPopover`, context-menu point anchors and menubar menus) and `CompletionList`; none of them toggles between spellings of a placement or listens on a window other than the anchor's.

If another target arrives while positioning is paused, including from a parent's layout update, the final target shall still resume position updates so the overlay measures its latest anchor.

Implementation: `src/utils/use-follow-anchor.ts`, `src/components/tooltip/anchored-tooltip.tsx`, `src/components/menu/menu-popover.tsx`, `src/components/context-menu/menu-anchor.ts`, `src/components/completion-list/completion-list.tsx`
Verification: `src/utils/use-follow-anchor.test.tsx`

## UIC-OVERLAY-POSITION-4 - Shared defaults

### UIC-OVERLAY-POSITION-4.1 - Named distances and delays

The distances and delays the library's overlays share shall be named once, in `src/utils/overlay-defaults.ts`, and every overlay shall take them from there rather than from a literal: `DEFAULT_OVERLAY_GUTTER` (8 pixels kept inside the boundary, React Aria's `containerPadding`) and `DEFAULT_OVERLAY_GAP` (6) between a floating toolbar and its anchor, `FLUSH_OVERLAY_OFFSET` (0) for an overlay flush against its anchor and the boundary, `DEFAULT_DROPDOWN_OFFSET` (4) between a field or trigger and its list, menu or panel, `DEFAULT_POINT_OFFSET` (2) for a point, caret or compact inline control, `SUBMENU_OFFSET` (-2) and `SUBMENU_CROSS_OFFSET` (-4) for a submenu, `TOOLTIP_OFFSET` (8, the room the reference arrow is drawn in), `POPOVER_OFFSET` (8) and `POPOVER_ARROW_OFFSET` (7), and the delays `TOOLTIP_DELAY` (500 milliseconds), `HOVER_CARD_DELAY` (600), `HOVER_CARD_CLOSE_DELAY` (200) and `LONG_PRESS_DELAY` (500). No library overlay passes a numeric literal as `offset`, `crossOffset` or `containerPadding`. The first two stay exported from the package; the others are internal.

Implementation: `src/utils/overlay-defaults.ts`
Verification: `src/utils/overlay-defaults.test.ts`
