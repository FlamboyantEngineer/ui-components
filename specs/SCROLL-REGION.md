# Scroll Region

`ScrollRegion` is an area that scrolls on its own. Its root frames a native scroll viewport, so content overflow, wheel, touch and keyboard scrolling stay with the browser. Optional overlay scrollbars replace the native ones with thumbs that take no layout space and show by a visibility mode, optional markers paint a decorative overview of the content beside the native vertical scrollbar, and the root publishes how far the content reaches past each edge and whether the region is scrolling or hovered. A component that already scrolls on its own is not wrapped in a second region.

Pointer ownership and drag lifecycle cleanup follow the shared [drag interaction contract](DRAG-INTERACTIONS.md).

## UIC-SCROLL-REGION-1 - Structure

### UIC-SCROLL-REGION-1.1 - Frame and viewport

`ScrollRegion` shall render a root frame holding a `ui-scroll-region__viewport` that scrolls and holds the children. The caller's native props ([UIC-COMPOSITION-2.4](COMPOSITION.md#uic-composition-24---native-props-of-containers): all of them but `dangerouslySetInnerHTML`), `id`, `ref`, `tabIndex` and `onScroll` go to the viewport; `className`, `hidden` and caller `data-*` attributes go to the root. The viewport element stays the same across option changes.

Implementation: `src/components/scroll-region/scroll-region.tsx`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-1.2 - Options

`ScrollRegion` shall publish `data-axis` (`x`, `y` by default, `both`, `none`), `data-overscroll` (`contain` by default, `auto`; `contain` stops scroll chaining only on the axes the region scrolls, so wheel input across an `x` region still scrolls the page vertically), `data-scrollbar` (`native` by default, `overlay`) and `data-scrollbar-visibility` ([UIC-SCROLL-REGION-2.8](#uic-scroll-region-28---scrollbar-visibility)). It grows by default (`data-grow`), clips only for `axis="none"` unless `clip` says otherwise, and with `fill` covers its nearest positioned ancestor (`data-fill`). With `columns` it lays the children out in a grid and publishes `data-columns`, `data-min-column-width` (for `fit`), `data-space` and `data-align` as `Grid` does ([LAYOUT.md](LAYOUT.md)).

Implementation: `src/components/scroll-region/scroll-region.tsx`, `labs/reference/scroll-region.css`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

## UIC-SCROLL-REGION-2 - Overlay scrollbars

### UIC-SCROLL-REGION-2.1 - Overlay mode

With `scrollbar="overlay"` the stylesheet shall hide the native scrollbars, the viewport shall be focusable (`tabIndex` 0 unless the caller sets one), and each axis that overflows shall get a `ui-scroll-region__track` (`data-orientation` `vertical` or `horizontal`) holding one `ui-scroll-region__thumb`. The root publishes `data-overflow-y` and `data-overflow-x` for the overflowing axes. Tracks and thumbs take pointer input ([UIC-SCROLL-REGION-2.9](#uic-scroll-region-29---track-presses)). The reference stylesheet isolates the root and lifts the tracks above every in-page part of the content (z-index 4), so a sticky header never covers a thumb.

Implementation: `src/components/scroll-region/scroll-region.tsx`, `src/components/scroll-region/overlay-scrollbars.tsx`, `labs/reference/scroll-region.css`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-2.2 - Thumb geometry

The library shall measure each track, which the stylesheet places, and size its thumb to the visible share of the content, at least 24 pixels and at most the track; the thumb's inline offset is the scroll position's share of the track's free length. In a right-to-left viewport the horizontal offset is measured from the left edge, so the thumb starts at the right.

Implementation: `src/components/scroll-region/overlay-scrollbars.tsx`, `src/components/scroll-region/use-overlay-metrics.ts`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-2.3 - Thumb semantics and keyboard

Each thumb shall be a focusable `role="scrollbar"` named by the provider's `scrollVertically` or `scrollHorizontally` string, controlling the viewport (`aria-controls`), with `aria-orientation` and its value from 0 to the scroll range. Arrow keys along its axis scroll 40 pixels, Page Up and Page Down one visible length, Home and End to the ends. A horizontal thumb's value counts from the inline start, so in a right-to-left region it is 0 at the right; Home and Page Up go toward the inline start and End and Page Down toward the inline end, while the arrow keys keep their physical direction. The thumb takes these keys before any ancestor sees them, so a thumb inside a collection row (a grid, list or table row) scrolls its viewport and the row focus stays where it is; keys the thumb leaves alone, such as the arrows across its axis, still reach the collection. These keys with Alt, Control or Meta, or during a text composition, are left to the browser and the system.

Implementation: `src/components/scroll-region/overlay-scrollbars.tsx`, `src/components/scroll-region/thumb-keys.ts`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-2.4 - Thumb pointer and wheel

Dragging a thumb shall keep the pointer through pointer capture and scroll the viewport in proportion to the travel; the wheel over a thumb scrolls the viewport, and not the page while the viewport can still scroll that way. At the viewport's edge, or within the last pixel of it, the wheel scrolls the page, as a native scrollbar's does. A zoom gesture, the wheel with Ctrl or Meta held (as a trackpad pinch reports), is left to the browser and the page: it neither scrolls the viewport nor is cancelled or stopped. Under an ancestor's axis-aligned `transform: scale()`, thumb travel is measured in the track's own layout pixels, so the thumb stays under the pointer; rotated or skewed ancestors are not supported.

Implementation: `src/components/scroll-region/overlay-scrollbars.tsx`, `src/components/scroll-region/thumb-drag.ts`, `src/components/scroll-region/use-thumb-wheel.ts`, `src/utils/wheel-scroll.ts`, `src/utils/element-scale.ts`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`, `src/utils/element-scale.test.ts`

### UIC-SCROLL-REGION-2.5 - Header inset

With `scrollbarInset="header"`, sticky headers inside the viewport that attach `useScrollRegionHeaderRef()` shall be measured, and the root publishes the tallest in `--ui-scroll-region-header-size` so the stylesheet starts the vertical track below it; Page Up and Page Down then move by the visible length below the header. Without the inset the hook returns `undefined`. [Table](TABLE.md) attaches the ref to its actual header automatically, including its grouped header rows; removing a Table or switching the inset off releases that registration.

Implementation: `src/components/scroll-region/scroll-region.tsx`, `src/components/scroll-region/use-overlay-metrics.ts`, `src/components/scroll-region/overlay-scrollbars.tsx`, `src/components/table/table-header.tsx`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-2.6 - Content lift

When content shorter than the viewport overflows only horizontally, the root shall publish the empty height below the content in `--ui-scroll-region-content-lift`, so the stylesheet can raise the horizontal track to sit under the content; otherwise it is 0.

Implementation: `src/components/scroll-region/use-overlay-metrics.ts`, `labs/reference/scroll-region.css`
Verification: `src/components/scroll-region/scroll-region.test.tsx`

### UIC-SCROLL-REGION-2.7 - Updates and cleanup

Overlay geometry shall refresh when the viewport, its children, the headers or the tracks resize and when a child of the viewport comes or goes, at once, and when content anywhere inside the viewport mutates (nodes, text or attributes such as a class or style, so a nested change that resizes no child counts), when an image inside it loads and when the viewport scrolls, also without `ResizeObserver`, coalesced to one read per animation frame. A read that finds the same geometry, edge distances and overview heights as the last one sets no state, so a content change that moves nothing renders and commits nothing. A region drawn again with new `children` and nothing else changed draws neither its overview nor its overlay scrollbars again. A region observes its viewport once: the overlay geometry, the edge distances and the overview share one resize observer, one mutation observer and one frame of reads. Unchanged targets retain their size observations through content mutations; added targets are observed once and removed targets are released. Regions update independently. A focused thumb that disappears because its axis stopped overflowing returns focus to the viewport and no longer counts as focused, so its tracks hide again by the visibility mode. Unmounting releases every observer and pending frame; later reports do nothing.

Implementation: `src/components/scroll-region/use-overlay-metrics.ts`, `src/utils/observe-viewport.ts`, `src/components/scroll-region/use-shared-viewport-observer.ts`, `src/components/scroll-region/overlay-scrollbars.tsx`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `src/utils/observe-viewport.test.ts`

### UIC-SCROLL-REGION-2.8 - Scrollbar visibility

`scrollbarVisibility` shall choose when overlay tracks show: `auto` (the default) while their axis overflows; `always` on every axis that scrolls, even when the content fits, where the thumb spans its track and leaves the tab order; `scroll` from a scroll until `scrollbarHideDelay` milliseconds (600 by default) pass without one; `hover` while a mouse or pen pointer is over the region, for the delay after it leaves, and while scrolling as in `scroll`. A focused thumb keeps its tracks shown. A track that shows or hides follows [Enter and Exit](ENTER-EXIT.md): it publishes `data-entering` while it appears and `data-exiting` while it leaves, and stays mounted until its exit animations end.

An unmeasured track shall use a zero-length thumb rather than compute a non-finite inline size.

Implementation: `src/components/scroll-region/scroll-region.tsx`, `src/components/scroll-region/use-scroll-activity.ts`, `src/components/scroll-region/overlay-scrollbars.tsx`, `labs/reference/scroll-region.css`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-2.9 - Track presses

A primary press on an overlay track beside its thumb shall scroll the viewport one visible length toward the pointer, within the scroll range, as a native scrollbar track does. Presses on the thumb start a drag instead ([UIC-SCROLL-REGION-2.4](#uic-scroll-region-24---thumb-pointer-and-wheel)).

Implementation: `src/components/scroll-region/overlay-scrollbars.tsx`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

## UIC-SCROLL-REGION-3 - Overview

### UIC-SCROLL-REGION-3.1 - Overview paint

With `overviewLayers` (named layers of markers; one list of markers is one layer, there is no single-list prop), in either scrollbar mode, a region whose content overflows its height shall publish `data-overview`, set `--ui-scroll-region-overview-image` on the root and render a decorative `ui-scroll-region__overview` (hidden from assistive technology, no pointer input) as tall as the viewport's visible height, for the stylesheet to place beside the native scrollbar or to paint the scrollbar track with; in overlay mode it comes before the tracks, so the reference sheet paints it on the vertical track's place, under the thumb. Scrolling and the scrollbars are untouched. A scroll container other than a region takes the same paint from [Scroll Overview](SCROLL-REGION.md). Content that fits paints nothing. Markers equal field by field to the previous ones, as a host that writes them inline passes, keep the subscription and the painted image. Removing the markers or unmounting releases the observers and the pending frame.

Implementation: `src/components/scroll-region/scroll-region.tsx`, `src/components/scroll-region/use-scroll-overview.ts`, `src/components/scroll-region/same-overview-layers.ts`, `src/utils/observe-viewport.ts`, `labs/reference/scroll-region.css`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-3.2 - Marker mapping

A marker (content-relative `top`, `height`, caller `color`, `priority`) shall map onto the visible height in proportion to the content height, cover at least two pixels, and win a shared pixel when its priority is lowest, whatever the marker order. Adjacent pixels of one color form one segment, and the image paints segments in the caller's colors over a transparent ground; opacity is the stylesheet's.

Implementation: `src/utils/scroll-overview.ts`
Verification: `src/utils/scroll-overview.test.ts`

### UIC-SCROLL-REGION-3.3 - Marker layers

`overviewLayers` shall resolve priorities within each named layer, then mix the colors of layers sharing a pixel with equal weight, in layer-name order (by code point, the same on every machine and in every locale), so the result does not depend on the order the caller lists them nor on where it is drawn. One layer paints its markers as they are, with no mixing. The mix is CSS `color-mix(in srgb, …)`, which every browser of the package floor (`browserslist`, UIC-LABS-1.6) supports; an older engine drops the whole image, so a host that targets one passes `overview`, whose image mixes nothing.

Implementation: `src/utils/scroll-overview.ts`, `src/components/scroll-region/use-scroll-overview.ts`, `package.json`
Verification: `src/utils/scroll-overview.test.ts`, `test/package.test.ts`

## UIC-SCROLL-REGION-4 - Scroll state

### UIC-SCROLL-REGION-4.1 - Edge distances

A region that scrolls on some axis shall publish, in either scrollbar mode, how far the content reaches past each edge of the viewport in whole pixels, up to a cap of 64 pixels (a farther edge publishes 64): `--ui-scroll-region-overflow-y-start` (scrolled past the top), `--ui-scroll-region-overflow-y-end` (left below the bottom), `--ui-scroll-region-overflow-x-start` and `--ui-scroll-region-overflow-x-end` (past the inline start and end, so the right edge is the start right to left), with `data-overflow-y-start`, `data-overflow-y-end`, `data-overflow-x-start` and `data-overflow-x-end` while each is above zero, for the stylesheet to fade or shadow the edges ([UIC-SCROLL-REGION-4.6](#uic-scroll-region-46---edge-fades)). They update when the viewport scrolls, resizes or its children change, without waiting for an animation frame, and once per animation frame when content deeper inside changes as overlay geometry does ([UIC-SCROLL-REGION-2.7](#uic-scroll-region-27---updates-and-cleanup)). A change that mutates nothing inside the viewport, such as a stylesheet swap, is read on the next resize or scroll. A region with `axis="none"` publishes none. A region the browser does not draw, such as one inside a collapsed panel (`checkVisibility()`, where the browser has it), is not measured, since reading it would lay out content the browser skips; it is measured once it shows, which resizes its viewport. Because of the cap, a viewport farther than 64 pixels from every edge renders nothing in React as it scrolls; the states, the edge callbacks and the bottom pin read the exact distances. Near an edge the distances change with every scroll, and a custom property that inherits restyles everything inside the region each time it changes: a stylesheet should register the four as `<length>` properties that do not inherit (`@property`) and read them on the root, as the reference stylesheet does, which passes each depth, capped at 8 pixels, to its fade through a registered length, so scrolling restyles the content only within 8 pixels of an edge.

Implementation: `src/components/scroll-region/scroll-region.tsx`, `src/components/scroll-region/use-scroll-edges.ts`, `labs/reference/scroll-region.css`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-4.2 - Scrolling and hovering

The root shall publish `data-scrolling` from a scroll until `scrollbarHideDelay` milliseconds pass without one, and `data-hovering` while a mouse or pen pointer is over the region, in either scrollbar mode, so the stylesheet can fade thumbs or edges in while the reader scrolls.

Implementation: `src/components/scroll-region/scroll-region.tsx`, `src/components/scroll-region/use-scroll-activity.ts`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-4.3 - Edge callbacks

`onTopReached` shall be called when a scroll brings the viewport to the top from below it, and `onBottomReached` when a scroll brings it to the bottom from above it, for loading more content. Mounting, resizing and the region's own scrolling to the bottom call neither. The viewport's `onScroll` still reports every scroll with its position.

Implementation: `src/components/scroll-region/use-scroll-edges.ts`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-4.4 - Stick to bottom

With `stickToBottom`, the viewport shall start scrolled to the bottom and stay there when its content or size changes while the reader is at the bottom (within a pixel), as a log or a conversation does, including content that changes deeper than the viewport's children. A scroll the browser makes as the content's extent changes, such as scroll anchoring, does not release it; only the reader's own scrolling does. Scrolling up releases it, and scrolling back to the bottom pins it again.

Implementation: `src/components/scroll-region/use-scroll-edges.ts`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

### UIC-SCROLL-REGION-4.5 - Scroll spy

`useScrollSpy(viewportRef, { ids, offset })` shall return the id of the current section of a scrolling viewport, such as a region's (its `ref`): the last of `ids` whose top has reached `offset` of the viewport's own pixels (0 by default) below its top, also under an ancestor `transform: scale()` (a box within a pixel of the viewport's rounded layout size counts as unscaled, so a fractional height adds no drift), the first before any has, and the last once the viewport is scrolled to its end. Ids are looked up in the viewport's tree (its shadow root, else its document); ids without an element there are skipped. It updates as the viewport scrolls or resizes, as a child resizes or content changes anywhere inside it (a section above the reader that grows moves every heading without a scroll), and as fonts finish loading, sharing a single read of the sections' positions per animation frame across these events. It also updates when the ids or the offset change, for a table of contents to mark its current entry. The ref is read again after every commit, so a viewport that mounts late or replaces the previous one under the same ref is followed. Without a viewport it returns `undefined`. `resolveScrollSpy(viewport, options)` exposes the rule.

Implementation: `src/components/scroll-region/use-scroll-spy.ts`, `src/utils/scroll-geometry.ts`
Verification: `src/components/scroll-region/use-scroll-spy.test.tsx`, `src/utils/scroll-geometry.test.ts`, `e2e/scroll-region.spec.ts`, `e2e/scaled-reveals.spec.ts`

### UIC-SCROLL-REGION-4.6 - Edge fades

Edge fades shall be off by default. With `showEdgeFades` enabled, a region that scrolls on some axis publishes `data-edge-fades` on the root, and the reference stylesheet then fades each edge the content reaches past as deep as its distance, up to 8 pixels, mirrored right to left. By default, and with `axis="none"`, the root carries no `data-edge-fades` and the reference stylesheet draws no fade; the edge distances and states ([UIC-SCROLL-REGION-4.1](#uic-scroll-region-41---edge-distances)) are published either way.

Implementation: `src/components/scroll-region/scroll-region.tsx`, `labs/reference/scroll-region.css`
Verification: `src/components/scroll-region/scroll-region.test.tsx`, `e2e/scroll-region.spec.ts`

## Scroll Overview

`ScrollOverview` is a custom vertical scrollbar for a scroll container whose native scrollbar the host hides (for example with `scrollbar-width: none`): a track that paints where markers sit in the container's content, scaled to its visible height, so a reader sees at a glance where matches, comments or changes are in a long document, and a thumb over the marks that follows and drives the scroll position. It works with any element that scrolls, given by `scrollRef`; [Scroll Region](SCROLL-REGION.md) paints the same overview under its own overlay thumb (UIC-SCROLL-REGION-3). Where the track goes (beside the container, over its edge, in a gutter) is the stylesheet's.

## UIC-SCROLL-REGION-5 - Markers

### UIC-SCROLL-REGION-5.1 - Paint

`ScrollOverview` shall render a `ui-scroll-overview` element, hidden from assistive technology, as tall as the container's visible height (`height` inline), and publish the overview image as `--ui-scroll-overview-image`: `overviewLayers`, the same named layers `ScrollRegion` takes (here with element markers too), mapped and mixed exactly as UIC-SCROLL-REGION-3.2 and 3.3 describe, and `none` when nothing paints, which the root publishes as `data-empty`, as it does while the content fits the container. The root takes the caller's `ref`, `className`, `id` and `data-*` attributes.

Implementation: `src/components/scroll-region/scroll-overview.tsx`, `src/utils/scroll-overview.ts`
Verification: `src/components/scroll-region/scroll-overview.test.tsx`, `e2e/scroll-region-scroll-overview.spec.ts`

### UIC-SCROLL-REGION-5.2 - Element markers

A marker may name an `element` (with its `color` and `priority`) in place of a content `top` and `height`. The overview shall measure the element's box from the top of the container's scrolled content, so the mark sits where the element is whatever the scroll position, in the container's own layout pixels under an ancestor's `transform: scale()` (as the thumb measures, 5.4), and measure again on the next frame when the container or a marked element resizes, the content changes (nodes, text or attributes anywhere inside), an image in it loads, or fonts finish loading. An element outside the container, or no longer in the document, marks nothing. The observers and the pending frame are released when the markers change or the overview unmounts. Markers are compared by their fields, so markers or layers written inline, new objects with equal fields on each render, neither rebuild the observers nor measure again.

Implementation: `src/components/scroll-region/scroll-overview.tsx`, `src/components/scroll-region/scroll-overview-markers.ts`, `src/utils/observe-viewport.ts`, `src/components/scroll-region/same-overview-layers.ts`
Verification: `src/components/scroll-region/scroll-overview.test.tsx`, `e2e/scroll-region-scroll-overview.spec.ts`

### UIC-SCROLL-REGION-5.3 - Activating a marker

Without `onMarkerActivate` a press on the track beside the thumb shall page the container one visible height toward it (UIC-SCROLL-REGION-5.4). With it, the root publishes `data-interactive` and a press on the track finds the marker drawn at that pixel (the lowest priority among those covering it), scrolls the container so the marker's top is at its top, and calls `onMarkerActivate` with the marker as given. A press where no marker is drawn pages toward it. The track stays hidden from assistive technology, so keyboard and screen reader users reach the same places through the host's own navigation.

Implementation: `src/components/scroll-region/scroll-overview.tsx`, `src/components/scroll-region/scroll-overview-markers.ts`
Verification: `src/components/scroll-region/scroll-overview.test.tsx`, `e2e/scroll-region-scroll-overview.spec.ts`

### UIC-SCROLL-REGION-5.4 - Thumb

While the content overflows the container, the overview shall draw a `ui-scroll-overview__thumb` over the marks (the root publishes `data-scrollable`), as long as the visible share of the content, at least 24 pixels, and placed along the track as far as the container is scrolled; it follows the container's scrolling at most once a frame. While the content fits, the thumb is hidden with the native `hidden` attribute. Dragging the thumb with the primary button scrolls the container in proportion to the thumb's travel, under an ancestor `transform: scale()` too; the drag keeps the pointer captured until release and its click neither pages nor activates a marker. A press on the track beside the thumb pages the container one visible height toward the press, unless a marker is pressed (UIC-SCROLL-REGION-5.3). The wheel over the track or thumb scrolls the container; at its edge it scrolls the page. The thumb, like the track, is hidden from assistive technology and takes no focus: the container scrolls from the keyboard natively. The reference sheet draws the thumb translucent, so the marks under it show through.

Implementation: `src/components/scroll-region/scroll-overview.tsx`, `src/components/scroll-region/thumb-drag.ts`, `src/components/scroll-region/use-scroll-top.ts`, `src/components/scroll-region/use-thumb-wheel.ts`, `labs/reference/scroll-region.css`
Verification: `src/components/scroll-region/scroll-overview.test.tsx`, `e2e/scroll-region-scroll-overview.spec.ts`

## Hooks

| Hook                                  | Kind      | Values / Meaning                                                 |
| ------------------------------------- | --------- | ---------------------------------------------------------------- |
| `ui-scroll-region`                    | root      | `scroll-area`                                                    | The frame.                                                 |
| `ui-scroll-region__viewport`          | slot      | `scroll-area-viewport`                                           | The scrolling element.                                     |
| `ui-scroll-region__overview`          | slot      |                                                                  | Decorative overview layer.                                 |
| `ui-scroll-region__track`             | slot      | `scroll-area-scrollbar`                                          | Overlay track of one axis, placed by the stylesheet.       |
| `ui-scroll-region__thumb`             | slot      | `scroll-area-thumb`                                              | Overlay thumb.                                             |
| `data-axis`                           | attribute | `x`, `y`, `both`, `none`                                         | Scrolling axes.                                            |
| `data-overscroll`                     | attribute | `contain`, `auto`                                                | Scroll chaining.                                           |
| `data-scrollbar`                      | attribute | `native`, `overlay`                                              | Scrollbar mode.                                            |
| `data-scrollbar-visibility`           | attribute | `auto`, `always`, `scroll`, `hover`                              | When overlay tracks show.                                  |
| `data-columns`                        | attribute | `1`, `2`, `3`, `4`, `6`, `12`, `fit`, `none`                     | Grid columns of the children.                              |
| `data-min-column-width`               | attribute | `sm`, `md`, `lg`, `xl`                                           | Smallest column of `columns="fit"`.                        |
| `data-space`                          | attribute | `none`, `3xs`, `2xs`, `xs`, `sm`, `md`, `lg`, `xl`, `2xl`, `3xl` | Grid gap.                                                  |
| `data-align`                          | attribute | `start`, `center`, `end`, `stretch`, `baseline`                  | Grid cell alignment.                                       |
| `data-orientation`                    | attribute | `vertical`, `horizontal`                                         | Track and thumb axis.                                      |
| `data-grow`                           | state     | `true`, `auto`, `none`                                           | Growth inside a flex parent.                               |
| `data-fill`                           | state     | `true`                                                           | Covers the nearest positioned ancestor.                    |
| `data-clip`                           | state     | `true`                                                           | Clips the content.                                         |
| `data-overflow-x`                     | state     | `true`                                                           | Overlay mode: the content overflows horizontally.          |
| `data-overflow-y`                     | state     | `true`                                                           | Overlay mode: the content overflows vertically.            |
| `data-overview`                       | state     | `true`                                                           | The overview paints.                                       |
| `data-edge-fades`                     | state     | `true`                                                           | `showEdgeFades`: the stylesheet fades scrolled edges.      |
| `data-overflow-y-start`               | state     | `true`                                                           | The content reaches above the viewport.                    |
| `data-overflow-y-end`                 | state     | `true`                                                           | The content reaches below the viewport.                    |
| `data-overflow-x-start`               | state     | `true`                                                           | The content reaches past the inline start.                 |
| `data-overflow-x-end`                 | state     | `true`                                                           | The content reaches past the inline end.                   |
| `data-scrolling`                      | state     | `true`                                                           | The viewport is scrolling, until the hide delay passes.    |
| `data-hovering`                       | state     | `true`                                                           | A mouse or pen pointer is over the region.                 |
| `data-entering`                       | state     | `true`                                                           | An overlay track is appearing.                             |
| `data-exiting`                        | state     | `true`                                                           | An overlay track is leaving.                               |
| `--ui-scroll-region-overview-image`   | property  |                                                                  | The overview image (`linear-gradient`).                    |
| `--ui-scroll-region-header-size`      | property  |                                                                  | Overlay mode: height of the registered headers, in pixels. |
| `--ui-scroll-region-content-lift`     | property  |                                                                  | Overlay mode: empty height below short content, in pixels. |
| `--ui-scroll-region-overflow-y-start` | property  |                                                                  | Distance scrolled past the top, in pixels.                 |
| `--ui-scroll-region-overflow-y-end`   | property  |                                                                  | Distance left below the bottom, in pixels.                 |
| `--ui-scroll-region-overflow-x-start` | property  |                                                                  | Distance scrolled past the inline start, in pixels.        |
| `--ui-scroll-region-overflow-x-end`   | property  |                                                                  | Distance left beyond the inline end, in pixels.            |
| `ui-scroll-overview`                  | root      |                                                                  | The overview track.                                        |
| `ui-scroll-overview__thumb`           | slot      |                                                                  | The thumb over the marks.                                  |
| `data-empty`                          | state     | `true`                                                           | Nothing paints.                                            |
| `data-interactive`                    | state     | `true`                                                           | A press on a marker scrolls to it.                         |
| `data-scrollable`                     | state     | `true`                                                           | The content overflows; the thumb shows.                    |
| `--ui-scroll-overview-image`          | property  |                                                                  | The overview image (`linear-gradient`), or `none`.         |
