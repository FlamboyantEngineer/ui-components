# Annotation Layer

`AnnotationLayer` anchors annotations (comments, suggestions, flags) to parts of the content it wraps and draws each anchor as highlight marks over it. An anchor is a set of rectangles the caller supplies, or an element inside the layer whose boxes the layer measures. `AnnotationMargin`, placed inside the layer beside the content, lays out a card for each annotation level with its anchor, stacked without overlap and keeping the current card aligned, and moves between them from the keyboard. Both share the current annotation, which the caller may control. Cards usually hold a [Comment Thread](COMMENT-THREAD.md).

## UIC-ANNOTATION-LAYER-1 - Layer

### UIC-ANNOTATION-LAYER-1.1 - Content and marks

`AnnotationLayer` shall render a root (`position: relative`) holding its `children`, then a `ui-annotation-layer__marks` element covering it (`position: absolute`, `inset: 0`, `pointer-events: none`) and hidden from assistive technology, which holds one `ui-annotation-layer__mark` per rectangle of each anchor, in the order of `annotations`, placed with its `top`, `left`, `width` and `height` inline. A mark of the current annotation publishes `data-current`.

Implementation: `src/components/annotation-layer/annotation-layer.tsx`
Verification: `src/components/annotation-layer/annotation-layer.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-1.2 - Anchors by rectangles or elements

An annotation's `rects` shall be its anchor, in pixels from the top left corner of the layer's content (inside its border, scrolling with it). Without `rects`, an annotation with a `targetId` naming an element inside the layer is anchored by that element's boxes (`getClientRects`, one per line of an inline element), measured in the same coordinates after each commit that changes the layer's `annotations` or `children` (its own state, such as the current annotation, measures nothing) and again as [UIC-ANNOTATION-LAYER-1.4](#uic-annotation-layer-14---keeping-measured-anchors-current) describes. The element is looked up by id in the layer's own tree (the shadow root holding the layer, else its document), so a layer inside a web component finds its targets and never anchors to an element of the same id elsewhere. An annotation with neither, or whose element is missing or outside the layer, has no anchor. Coordinates are the layer's own CSS pixels: under a scale an ancestor applies (the same or different across and down), measured boxes, presses and the margin's place are divided by that scale (the layer's drawn size over its own `offsetWidth` and `offsetHeight`), so marks and caller `rects` stay on their anchors and are hit where they show. A rotated or skewed layer is not supported.

Implementation: `src/components/annotation-layer/annotation-layer.tsx`, `src/components/annotation-layer/anchor-geometry.ts`
Verification: `src/components/annotation-layer/annotation-layer.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-1.3 - The current annotation

The current annotation shall be `currentKey` when set (`null` for none), else held by the layer from `defaultCurrentKey`, and `onCurrentKeyChange` is called with each annotation that becomes current. A press inside the layer, outside its margin, that lands within a mark's rectangle (in the layer's coordinates of UIC-ANNOTATION-LAYER-1.2) makes that annotation current; where marks overlap, the annotation listed last wins.

Implementation: `src/components/annotation-layer/annotation-layer.tsx`, `src/components/annotation-layer/anchor-geometry.ts`
Verification: `src/components/annotation-layer/annotation-layer.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-1.4 - Keeping measured anchors current

The layer shall measure its target elements again, and so redraw their marks and hit test where they are now, when its content changes without the layer rendering: a node added, removed or edited anywhere inside it (other than its own marks and margin), a scroll of an element inside it, fonts finishing loading in its document (which moves text inside boxes that keep their size), or a resize of the layer, of a target or of an ancestor of a target inside the layer. When the caller changes an annotation's target, the layer follows resizes of the new target and its ancestors, even when the content stays the same. Content changes, scrolls and font loads are coalesced into one measurement on the next animation frame; resizes measure when observed. Scrolling the layer itself measures nothing, since anchors are in its content coordinates. A target that appears or disappears with such a change gains or loses its marks. The observers and listeners stop when the layer unmounts. For a change none of these report, such as a CSS transform, `handleRef` gives an `AnnotationLayerHandle` whose `remeasure()` measures every target at once. Caller `rects` are never measured.

Implementation: `src/components/annotation-layer/annotation-layer.tsx`, `src/components/annotation-layer/observe-targets.ts`
Verification: `src/components/annotation-layer/annotation-layer.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-1.5 - Clipped anchors

An anchor measured from a target element shall show only what the elements between the target and the layer let show: each of its boxes is cut to the area inside the border and scrollbars of every such element whose `overflow` clips (anything other than `visible`, on each axis on its own), and a box none of which shows is left out. The marks and hit testing use the same visible parts, so a press on content over a clipped part activates nothing. An anchor scrolled or clipped wholly out of view draws no mark and cannot be pressed, but keeps its annotation: its card is not orphaned and stays level with where the anchor is (the top of its visible parts, else of its boxes). Scrolling it back into view draws it again. The layer's own overflow clips its marks as it clips its content, and caller `rects` are drawn as given.

The reference sheet draws a mark as a pale yellow highlight without an underline, stronger for the current annotation, and keeps it inside the measured mark, so a clipped mark never extends beyond the clipping edge.

Implementation: `src/components/annotation-layer/anchor-clip.ts`, `src/components/annotation-layer/anchor-geometry.ts`, `src/components/annotation-layer/annotation-layer.tsx`, `labs/reference/annotation-layer.css`
Verification: `src/components/annotation-layer/annotation-layer.test.tsx`, `e2e/annotation-layer.spec.ts`

## UIC-ANNOTATION-LAYER-2 - Margin

### UIC-ANNOTATION-LAYER-2.1 - Cards

`AnnotationMargin` shall render a `ui-annotation-layer__margin` element (`role="list"`, named by the caller's labelling props or the provider's `annotations` string) holding one `ui-annotation-layer__card` (`role="listitem"`) per annotation of the layer around it, in the order of their anchors from the top and then the annotations without an anchor. Each card holds what `renderCard(annotation, { isCurrent, isOrphaned })` returns and publishes `data-current` for the current annotation and `data-orphaned` for one without an anchor (a target scrolled or clipped out of view still is one, UIC-ANNOTATION-LAYER-1.5). A margin outside an `AnnotationLayer` throws.

A card draws again only when its annotation (by identity), its state, its tab stop, its place or `renderCard` changes, so a layer drawn again with the same annotations and a `renderCard` that keeps its identity draws no card, and a card whose anchor moved draws that card alone. A measure of the targets or of the margin that finds what the last one found sets no state, so such a layer commits once.

Numeric and text IDs, such as `1` and `'1'`, identify distinct entries, for the cards and for the layer's marks; removing one preserves the other entry's rendered card and marks.

Implementation: `src/components/annotation-layer/annotation-margin.tsx`, `src/components/annotation-layer/annotation-card-entry.tsx`, `src/components/annotation-layer/annotation-context.ts`, `src/components/annotation-layer/annotation-layer.tsx`, `src/core/strings/diff.ts`
Verification: `src/components/annotation-layer/annotation-layer.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-2.2 - Stacking without overlap

`stackAnnotationCards` shall place each anchored card at the top of its anchor, measured from the top of the margin, unless the card before it reaches lower, then `gap` pixels (8 by default) under that card. No card starts above the margin's top, unless `crowding` lets it (UIC-ANNOTATION-LAYER-2.8). The current card stays level with its anchor where the cards before it fit above it: they move up from it, and the cards after it move down; where they do not fit, they start at the margin's top and push the current card down. Cards without an anchor follow the lowest card, one under another. Each card is placed with `position: absolute` and its `top` inline, and the margin (`position: relative`) takes the `min-height` that holds every card.

Finding an anchor’s first rectangle shall use a reduction without allocating a list of tops or depending on an argument limit.

Implementation: `src/components/annotation-layer/stack-cards.ts`, `src/components/annotation-layer/annotation-margin.tsx`, `src/components/annotation-layer/anchor-geometry.ts`
Verification: `src/components/annotation-layer/annotation-margin.test.tsx`, `src/components/annotation-layer/stack-cards.test.ts`, `src/components/annotation-layer/annotation-layer.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-2.3 - Measuring

The margin shall measure its own top in the layer's content and the height of each card after each commit and again when the margin or a card resizes, and lay the cards out again when those change.

Implementation: `src/components/annotation-layer/annotation-margin.tsx`
Verification: `src/components/annotation-layer/annotation-layer.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-2.4 - Keyboard

The cards shall form one tab stop (`tabIndex` 0 on the current card, else the first, -1 on the others). While a card itself has focus, ArrowDown and ArrowUp focus the next and the previous card, and Home and End the first and the last. Focus moving into a card, from the keyboard or a press, makes its annotation current (a press once it is released, UIC-ANNOTATION-LAYER-2.11).

Implementation: `src/components/annotation-layer/annotation-margin.tsx`
Verification: `src/components/annotation-layer/annotation-layer.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-2.5 - Icons

With `presentation="icons"` (`'cards'` by default), the margin shall hold, per annotation, a `ui-annotation-layer__entry` (`role="listitem"`) in place of the card: a marker button (`ui-annotation-layer__marker`) named by the provider string `annotationMarker` (its place and the count), drawing `renderMarker(annotation, { isCurrent, isOrphaned, isOpen })` or else its number, hidden from assistive technology. Entries are placed and stacked as cards are (UIC-ANNOTATION-LAYER-2.2 and 2.3, measuring each entry), so markers on the same line stack one under another. Activating a marker toggles its annotation's card, a `ui-annotation-layer__card` below it holding `renderCard`; the marker publishes `aria-expanded` and, while open, `aria-controls` naming the card. Several cards may be open at once: `openKeys` controls which, else the margin holds them from `defaultOpenKeys`, and `onOpenKeysChange` is called with each new set. The markers are the one tab stop and move as cards do (UIC-ANNOTATION-LAYER-2.4); focus moving into an entry makes its annotation current, which the entry and its marker publish as `data-current`. Escape inside an open card, unless its content handled it or an input method composition owns it, closes it and focuses its marker. An entry publishes `data-open` while its card is open and `data-orphaned` as a card does.

Implementation: `src/components/annotation-layer/annotation-margin.tsx`, `src/components/annotation-layer/annotation-marker.tsx`
Verification: `src/components/annotation-layer/annotation-margin-icons.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-2.6 - Presentation and empty margins

The margin shall publish `data-presentation` (`cards` or `icons`) and, while the layer has no annotations, `data-empty`, so a host can hide or narrow it.

Implementation: `src/components/annotation-layer/annotation-margin.tsx`
Verification: `src/components/annotation-layer/annotation-margin-icons.test.tsx`

### UIC-ANNOTATION-LAYER-2.7 - Placing each entry

`getInlineOffset(annotation)` shall place each card, or in the icons presentation each entry, with its inline-start edge that many pixels from the margin's inline-start edge (`inset-inline-start` inline, beside its `top`), so entries can follow the edge of the page or sheet each annotation sits on; a negative offset reaches before the margin. An annotation for which it returns `undefined`, or a margin without it, leaves the entry where the stylesheet puts it. The offset never changes the stacking (UIC-ANNOTATION-LAYER-2.2).

Implementation: `src/components/annotation-layer/annotation-margin.tsx`, `src/components/annotation-layer/annotation-marker.tsx`
Verification: `src/components/annotation-layer/annotation-margin.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-2.8 - Cards that do not fit above the current one

`crowding` (`stackAnnotationCards` option and margin prop, `'push'` by default) shall say what the cards before the current one do where they do not fit between the margin's top and the current card's anchor: `push` starts them at the top and pushes the current card down (UIC-ANNOTATION-LAYER-2.2); `overflow` starts them above the top (the host's stylesheet lets the margin's overflow show); `overlap` spreads them evenly between the top and the current card, each no lower than its anchor, so each later card, drawn over the one before it, leaves its first lines showing. With `overflow` and `overlap` the current card stays level with its anchor even in a dense cluster at the start of the content; cards after it stack below it as before. Where the cards before it fit, every option stacks them as `push` does. Below, cards already extend the margin's `min-height` (UIC-ANNOTATION-LAYER-2.2).

Implementation: `src/components/annotation-layer/stack-cards.ts`, `src/components/annotation-layer/annotation-margin.tsx`
Verification: `src/components/annotation-layer/stack-cards.test.ts`

### UIC-ANNOTATION-LAYER-2.9 - Focus leaving the margin

With `clearsCurrentOnBlur`, focus leaving the margin, and any popup a card opened elsewhere in the document, shall make no annotation current (`onCurrentKeyChange(null)`), once focus has settled outside. Focus moving between cards, or between a card and a popup it rendered, keeps the current annotation. Turning off the option before focus settles cancels the pending clear. Without it, the current annotation stays until another becomes current.

Implementation: `src/components/annotation-layer/margin-focus.ts`, `src/components/annotation-layer/annotation-margin.tsx`
Verification: `src/components/annotation-layer/annotation-margin.test.tsx`

### UIC-ANNOTATION-LAYER-2.10 - Menus in a card

Focus that lands on a button in a card that opens a menu or another popup (a button with `aria-haspopup` other than `false`), or inside a popup a card rendered elsewhere in the document, shall not make the card's annotation current (UIC-ANNOTATION-LAYER-2.4), so the first press on an inactive card's menu button opens its menu without selecting the card or moving it. Focus on the card itself or any other control in it activates it as before, including a text box that offers completions (`aria-haspopup="listbox"`), such as a reply composer.

Implementation: `src/components/annotation-layer/margin-focus.ts`, `src/components/annotation-layer/annotation-margin.tsx`
Verification: `src/components/annotation-layer/annotation-margin.test.tsx`

### UIC-ANNOTATION-LAYER-2.11 - Pressing a card's control

Focus that a primary pointer press brings into a card, or in the icons presentation into an entry, shall make its annotation current (UIC-ANNOTATION-LAYER-2.4) only once the press is released or cancelled and the click it brings has run, and then only while focus is still in that card or entry. So the cards are not laid out again around the newly current one while the press is held, and the first press on a control of an inactive card, such as a card below the current one that would move up, acts on that control: its click lands where it was pressed. Focus from the keyboard activates at once, as before.

Implementation: `src/components/annotation-layer/margin-focus.ts`, `src/components/annotation-layer/annotation-card-entry.tsx`, `src/components/annotation-layer/annotation-marker.tsx`
Verification: `src/components/annotation-layer/annotation-margin.test.tsx`, `e2e/annotation-layer.spec.ts`

## UIC-ANNOTATION-LAYER-3 - Accessibility and hooks

### UIC-ANNOTATION-LAYER-3.1 - Decorative marks, listed cards

Marks shall be decoration only: the anchored content keeps its own semantics and the marks are hidden from assistive technology. The cards are a named list in reading order, reachable in one tab stop, with each card's own controls inside.

Implementation: `src/components/annotation-layer/annotation-layer.tsx`, `src/components/annotation-layer/annotation-margin.tsx`
Verification: `src/components/annotation-layer/annotation-layer.test.tsx`, `e2e/annotation-layer.spec.ts`

### UIC-ANNOTATION-LAYER-3.2 - Hooks and caller attributes

`AnnotationLayer` and `AnnotationMargin` shall carry the hooks below, append the caller's `className`, and forward `id` and caller `data-*` attributes to their roots.

Implementation: `src/components/annotation-layer/annotation-layer.tsx`, `src/components/annotation-layer/annotation-margin.tsx`
Verification: `src/components/annotation-layer/annotation-layer.test.tsx`

## Hooks

| Hook                          | Kind  | Values           | Description                                                                      |
| ----------------------------- | ----- | ---------------- | -------------------------------------------------------------------------------- |
| `ui-annotation-layer`         | root  |                  | The `AnnotationLayer` element around the content.                                |
| `ui-annotation-layer__marks`  | slot  |                  | The element covering the layer that holds the marks.                             |
| `ui-annotation-layer__mark`   | slot  |                  | One rectangle of an anchor.                                                      |
| `ui-annotation-layer__margin` | slot  |                  | The `AnnotationMargin` list of cards.                                            |
| `ui-annotation-layer__card`   | slot  |                  | One annotation's card.                                                           |
| `ui-annotation-layer__entry`  | slot  |                  | One annotation in the icons presentation: its marker, then its card while open.  |
| `ui-annotation-layer__marker` | slot  |                  | The button that opens and closes an annotation's card in the icons presentation. |
| `data-presentation`           | state | `cards`, `icons` | On the margin: how it shows its annotations.                                     |
| `data-empty`                  | state | `true`           | On the margin while the layer has no annotations.                                |
| `data-open`                   | state | `true`           | On an entry whose card is open.                                                  |
| `data-current`                | state | `true`           | On the marks, the card, the entry and the marker of the current annotation.      |
| `data-orphaned`               | state | `true`           | On the card or entry of an annotation without an anchor.                         |
