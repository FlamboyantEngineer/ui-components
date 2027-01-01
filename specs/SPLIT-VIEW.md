# Split View

`SplitView` holds panes side by side or stacked. With a fixed `ratio` the stylesheet sizes two tracks; with `panes` a window splitter between each pair resizes them by pointer and keyboard, following the WAI-ARIA window splitter pattern, with percent or fixed pixel panes and panes that collapse. `ResizeHandle` is that splitter on its own, for a host that keeps its own sizes in any unit. A split fills its host and gives each pane its own scrolling, so it divides views, not page content.

Configure pane bounds, initial sizes and persistence directly on `SplitView`.

Pointer ownership and drag lifecycle cleanup follow the shared [drag interaction contract](DRAG-INTERACTIONS.md).

## UIC-SPLIT-VIEW-1 - Fixed split

### UIC-SPLIT-VIEW-1.1 - Orientation and ratio

`SplitView` without `panes` shall render its children directly in its root and publish `data-orientation` (`horizontal`, the default, side by side; `vertical`, stacked), `data-ratio` and `data-space` (the gap, `none` by default, from the layout spacing scale). Ratios: `equal` (the default) halves; `main-sidebar` a flexible main track and a bounded sidebar; `main-rail` a flexible main track and a fixed-width rail; `content-main` and `main-content` a track sized to its content before or after a flexible one. It renders no separator.

Implementation: `src/components/split-view/split-view.tsx`, `labs/reference/split-view.css`
Verification: `src/components/split-view/split-view.test.tsx`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-1.2 - Containment

A split shall fill and clip by default (`data-fill`, `data-clip`), and take `grow` like the layout primitives ([LAYOUT.md](LAYOUT.md)). `fill={false}` and `clip={false}` turn them off.

Implementation: `src/components/split-view/split-view.tsx`
Verification: `src/components/split-view/split-view.test.tsx`

### UIC-SPLIT-VIEW-1.3 - Parent dimensions and fixed tracks

On either kind of split, `getOrientation({ width, height })` shall choose the orientation from the parent’s content box in CSS pixels. Until measured, or without a resize observer, `orientation` applies. The parent should constrain the dimensions used by the callback independently of its children. Changing orientation keeps the children mounted, including their focus and drafts.

On a split without separators, `fixedPane={{ pane: 'first', size: 144 }}` or `pane: 'second'` shall override `ratio`, assigning the specified track that many pixels and the other the remaining space. The track shrinks to fit if necessary. Negative or non-finite sizes count as zero. The grid template follows the resolved axis.

Implementation: `src/components/split-view/use-split-orientation.ts`, `src/components/split-view/split-view.tsx`
Verification: `src/components/split-view/split-view-responsive.test.tsx`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-1.4 - Frame

`SplitView`, with or without `panes`, shall publish `data-bordered`: `true` by default, where the reference stylesheet draws the split's frame, and `false` with `isBordered={false}`, for a split inside a panel that draws its own, where the frame is left out and the panes reach the panel's edges. A resizable split keeps its separators either way.

Implementation: `src/components/split-view/split-view.tsx`, `src/components/split-view/resizable-split-view.tsx`, `labs/reference/split-view.css`
Verification: `src/components/split-view/split-view-frame.test.tsx`

## UIC-SPLIT-VIEW-2 - Resizable split

### UIC-SPLIT-VIEW-2.1 - Structure

`SplitView` with `panes` (two or more) shall render each child in a `ui-split-view__pane` element, in pane order, with a `ResizeHandle` between each pair, and publish `data-resizable`. The first two panes publish `data-pane` `first` and `second`. Each pane has a required `id`, its identity and its element's id, and each separator's `aria-controls` names the two panes beside it. A pane inserted, removed or moved around another leaves that pane's content and focus as they were: children follow the panes by `id`. While the persistence owner is unchanged, committed sizes also follow panes by `id`, a new pane starting at its default size. Remembered reopening sizes also follow pane IDs when identical-shape panes reorder within the same owner (2.4). Separators are named by `separatorLabel` (a text, or a function of the separator's index from 0), or the provider's `resize` string.

Implementation: `src/components/split-view/split-view.tsx`, `src/components/split-view/resizable-split-view.tsx`
Verification: `src/components/split-view/split-view.test.tsx`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-2.2 - Size and bounds

Each percent pane's size shall be a percentage of the space the pixel panes leave (of the whole split without them), applied inline as its flex basis, except the last percent pane, which publishes `data-flexible` and takes the space the others leave, separators included. A separator between percent panes reports the size of the pane before it; its bounds combine both panes' `minSize` and `maxSize` (the pane's own bounds directly, the other pane's as their complement within the pair), 10 to 90 by default, and conflicting bounds collapse to the upper one. Moving it resizes only those two panes. The starting sizes are stored sizes, else `defaultSizes`, else equal shares, fitted to the bounds; a size that is not a finite number, from any source, reads as the pane's own starting size without one (an equal share, or a pixel pane's `minSize`), the flexible pane's smallest size winning over its neighbours'. A `minSize`, `maxSize` or `collapsedSize` that is not a finite number reads as its default.

Implementation: `src/components/split-view/split-view.tsx`, `src/components/split-view/split-layout.ts`, `src/components/split-view/resizable-split-view.tsx`, `labs/reference/split-view.css`
Verification: `src/components/split-view/split-view.test.tsx`, `src/components/split-view/split-layout.test.ts`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-2.3 - Controlled and uncontrolled size

`sizes` shall control every pane's size; without it the split keeps its own, starting from `defaultSizes`. `onSizesChange` receives every pane's new sizes during a drag and on each key step; `onSizesChangeEnd` receives them after a drag ends, a key step, a collapse, an opening or a resize. A drag that reported a change and then was abandoned without an end (a cancelled pointer, a lost capture, a disabled handle, a drag released where it began) calls `onSizesChangeCancel`: an uncontrolled split returns to its sizes before the drag, and a controlled split, which saw only `onSizesChange`, restores its own value there. A press that never moved reported no change, so it calls none of the three. Sizes are the one size API: there is no two-pane shorthand.

Implementation: `src/components/split-view/use-split-sizes.ts`
Verification: `src/components/split-view/split-view.test.tsx`

### UIC-SPLIT-VIEW-2.4 - Persisted size

With `persistKey`, an uncontrolled split shall restore its sizes from the provider storage ([PROVIDER.md](PROVIDER.md)) under that key and save them when a drag ends, after each key step and after a collapse, an opening or a resize, never during a drag. The stored value pairs each size with its pane's ID (`{ "ids": [...], "sizes": [...] }`) and is read by ID: a pane keeps its own size when the host shows the panes in another order, a pane the stored value does not name takes its default size, and a stored pane no longer shown is dropped. A stored value of another shape falls back to the default sizes. A drag belongs to the storage, the key, the ordered pane IDs and the panes' units and bounds it began under. Changing any of these cancels the drag even when the same separator stays mounted. The split releases capture, clears its resizing state and shield, and restores the new layout by pane ID. A drag that reported changes issues one cancellation, with no end or save. A surviving pane keeps its reopening size by ID when panes with the same bounds and units move or replace one another. They reset with the storage key, adapter or pane bounds and units.

A change of persistence key or provider storage adapter shall read the new owner's stored sizes (or defaults) by pane ID, just as a fresh mount of that configuration would, including reordered, replaced, inserted or removed panes. Switching owners alone shall neither save sizes nor report size changes. Without a persistence key, changing the adapter shall preserve committed sizes by pane ID.

Implementation: `src/components/split-view/use-split-sizes.ts`
Verification: `src/components/split-view/split-view.test.tsx`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-2.5 - Pixel panes

A pane with `unit="pixel"` shall keep a fixed size in pixels (its `defaultSizes` entry, else its `minSize`, else 0), applied inline as its flex basis, while the percent panes share what it leaves as the split resizes. A separator beside a pixel pane reports and changes that pane's size in pixels, between its `minSize` (0 by default) and its `maxSize`, at most the pixels the percent panes hold; when the pixel pane is after the separator, moving toward the inline end shrinks it. Its keyboard steps are a share of the split's measured length. While the length is unavailable, an explicit finite maximum still applies. With neither a measurement nor a finite maximum, End triggers no change, callback or storage write. A split whose panes are all in pixels has no flexible pane: every pane keeps its own size as its flex basis whatever the split's length, the space they leave stays empty after the last pane, and each separator sizes the pane before it, so the last pane changes size only through `sizes`, `resize`, or collapsing and opening.

Implementation: `src/components/split-view/split-layout.ts`, `src/components/split-view/resizable-split-view.tsx`
Verification: `src/components/split-view/split-layout.test.ts`, `src/components/split-view/split-view.test.tsx`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-2.6 - Collapsible panes

A pane with `isCollapsible` shall collapse to its `collapsedSize` (0 by default) when a drag takes it below half way between that size and its `minSize`, snapping back to `minSize` above it, and when Enter is pressed on a separator beside it (the sized pane first). Enter on that separator opens it again at the size it had before collapsing, taking the space from the next open percent pane or, if there is none, the previous open percent pane. A closed neighbour retains its collapsed size, including a nonzero rail. That remembered size belongs to the pane ID, so identical-shape panes can reorder and each reopen at its own previous size, within the same owner (2.4). A collapsible pane lowers its separator's smallest value to the collapsed size, so Home collapses it and End opens it. A collapsed pane publishes `data-collapsed`, and one collapsed to 0 is `inert`, so its hidden content takes no focus and stays out of the accessibility tree. `onCollapse` and `onExpand` receive the ID of a pane that collapses or opens again. A collapse or opening reported during a drag that is then abandoned is paired with the opposite report when the split returns to its sizes before the drag, so a host mirroring the collapsed state from the two callbacks stays right. A collapsible flexible pane that the other panes' sizes would push below zero is not collapsed by it: it stays open at its `minSize`, and the percent panes before it give the difference, so the sizes add up to 100 and fitting them again changes nothing. A flexible pane already collapsed stays shut: when the other panes hold less than the rest, the nearest open percent pane before it takes the difference, and when they hold more (sizes a host passes that add up past 100, or a pane added while the last one is collapsed), the open percent panes before it give the excess back, nearest first, none below its `minSize`.

Implementation: `src/components/split-view/split-layout.ts`, `src/components/split-view/use-split-sizes.ts`, `src/components/split-view/resizable-split-view.tsx`
Verification: `src/components/split-view/split-layout.test.ts`, `src/components/split-view/split-view.test.tsx`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-2.7 - Imperative handle

`handleRef` shall receive `collapse(id)`, which collapses a collapsible pane and gives its share to the next open percent pane or, failing that, the previous open percent pane, `expand(id)`, which opens a collapsed pane at its size before collapsing, else its smallest size, and `resize(sizes)`, which sets every pane's size fitted to the bounds. Each change reports through the size callbacks and persists like a key step. A missing pane or a request whose fitted sizes match the latest sizes, including earlier commands in that event, produces no callback or storage write. A drag still reports its final commit after previewing those same sizes.

Implementation: `src/components/split-view/use-split-sizes.ts`, `src/components/split-view/resizable-split-view.tsx`
Verification: `src/components/split-view/split-view.test.tsx`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-2.8 - Independent sizes by orientation

With `getOrientation`, a resizable split shall keep separate committed and reopening sizes for each orientation, initially from the same defaults. When `persistKey` is set, the committed sizes use its `:horizontal` and `:vertical` subkeys. Switching orientation abandons an active drag (2.3), moves the keyboard controls to the new axis, and restores its bounded sizes without committing a change. For each surviving pane whose collapse state the abandoned drag reported, the split compares its last report with the restored state and emits a correcting `onCollapse` or `onExpand` only if they differ. An ordinary axis change emits neither. Controlled `sizes` continue to apply to both axes and bypass storage. Without `getOrientation`, the original single key and sizes continue to apply when the caller changes `orientation`.

Implementation: `src/components/split-view/use-split-orientation.ts`, `src/components/split-view/resizable-split-view.tsx`, `src/components/split-view/use-split-sizes.ts`
Verification: `src/components/split-view/split-view-responsive.test.tsx`, `e2e/split-view.spec.ts`

## UIC-SPLIT-VIEW-3 - Resize handle

### UIC-SPLIT-VIEW-3.1 - Separator semantics

`ResizeHandle` shall render a focusable `role="separator"` whose `aria-orientation` is the bar's own direction (`vertical` between side-by-side panes, `horizontal` between stacked ones, also published in `data-orientation`) and whose `aria-valuenow`, `aria-valuemin` and `aria-valuemax` report its value and bounds, rounded. A separator without a finite maximum omits `aria-valuemax`. It holds a decorative `ui-resize-handle__grip`.

Implementation: `src/components/split-view/resize-handle.tsx`
Verification: `src/components/split-view/split-view.test.tsx`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-3.2 - Keyboard

The arrow keys along the separator's axis (Left and Right for a vertical bar, Up and Down for a horizontal one) shall move it by 5 % of `extent` (100 by default), Shift+arrows by 1 %, and Home and End shall jump to the smallest and largest value. Steps clamp to the bounds. End is ignored while the largest value is unbounded. Moving toward the inline end or down grows the pane before the separator, so in a right-to-left locale Left grows it. With `sizedPane="after"` the value sizes the pane after the separator and the directions reverse. These keys with Alt, Control or Meta, or during a text composition, are left to the browser and the system. Other keys are left to the page.

Implementation: `src/components/split-view/resize-handle.tsx`
Verification: `src/components/split-view/split-view.test.tsx`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-3.3 - Pointer resizing

A primary-button press on the separator shall start a drag that keeps the pointer through pointer capture on the separator; moving along the axis changes the value by the travel times the units per pixel that `getUnitsPerPixel` returns when the drag starts (1 by default), and release ends it. A pointer cancellation or a lost capture abandons it instead: the handle reports `onChangeCancel` and no end, and an uncontrolled split returns to the sizes it had before the drag. Escape once the pointer has moved abandons it the same way and reaches nothing else, such as a dialog around the split. While a drag is in progress the separator and its split publish `data-resizing`, and a `ui-resize-handle__shield` covers the viewport (fixed, inline) so the stylesheet can keep the resize cursor everywhere. The shield renders through a portal on the highest overlay layer (`toast`), so no transformed or filtered ancestor confines it and no overlay covers it. Keyboard resizing never enters this state. Under an ancestor's axis-aligned `transform: scale()`, pointer travel is measured in the split's own layout pixels, so the dragged edge stays under the pointer; rotated or skewed ancestors are not supported.

Implementation: `src/components/split-view/resize-handle.tsx`, `src/components/split-view/resizable-split-view.tsx`, `src/utils/element-scale.ts`
Verification: `src/components/split-view/split-view.test.tsx`, `e2e/split-view.spec.ts`, `src/utils/element-scale.test.ts`, `src/utils/pointer-drag-escape.test.tsx`

### UIC-SPLIT-VIEW-3.4 - Standalone handle

`ResizeHandle` shall work outside `SplitView` in any unit: the caller passes `value`, `minValue`, `maxValue`, `extent` and `getUnitsPerPixel` and receives `onChange`, `onChangeEnd` and `onResizingChange`. An enabled handle is in the tab order (`tabIndex` 0) unless the caller passes its own `tabIndex`, such as `-1` for a handle that only the pointer drags while another control takes the keyboard. `isDisabled` removes it from the tab order even with an explicit `tabIndex`, ignores input and publishes `data-disabled` and `aria-disabled`. Becoming disabled during a drag shall release capture, clear the resizing state and shield, and report `onResizingChange(false)` without `onChangeEnd`; re-enabling requires a new press. A change of `resetKey`, `orientation`, `sizedPane` or the writing direction during a drag abandons it the same way without disabling later presses, and so does unmounting the handle. Every abandoned drag calls `onChangeCancel`, so a caller holding a live preview of the drag drops it. A press that never moves, or a drag that ends at the value it began with, changes nothing: it calls `onChangeCancel` rather than `onChangeEnd`, so a split with `persistKey` writes nothing to storage, and an arrow key or Home or End at the limit already reached calls neither `onChange` nor `onChangeEnd`. `size` (`xs`, `sm`, `md` or `lg`, default `md`) sets how thick the bar and its grip are drawn, published as `data-size`; it changes no behaviour. `SplitView` with `panes` passes its `size` to every separator.

Implementation: `src/components/split-view/resize-handle.tsx`
Verification: `src/components/split-view/split-view.test.tsx`, `e2e/split-view.spec.ts`

### UIC-SPLIT-VIEW-3.5 - Hooks and caller attributes

`SplitView` and `ResizeHandle` shall carry the hooks below, append the caller's `className`, and forward native props ([UIC-COMPOSITION-2.4](COMPOSITION.md#uic-composition-24---native-props-of-containers): all of them but `dangerouslySetInnerHTML`), `ref` and caller `data-*` attributes to their root. A disabled `ResizeHandle` still passes pointer and key events to the caller's own handlers while ignoring them itself.

Implementation: `src/components/split-view/split-view.tsx`, `src/components/split-view/resizable-split-view.tsx`, `src/components/split-view/resize-handle.tsx`
Verification: `src/components/split-view/split-view.test.tsx`

## Hooks

| Hook                       | Kind      | Values                                                                                              | Description                                                |
| -------------------------- | --------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `ui-split-view`            | root      | `resizable-panel-group`                                                                             | The split's `<div>`.                                       |
| `ui-split-view__pane`      | slot      | `resizable-panel`                                                                                   | A pane of a resizable split.                               |
| `ui-resize-handle`         | root      | `resizable-handle`                                                                                  | The separator.                                             |
| `ui-resize-handle__grip`   | slot      |                                                                                                     | Decorative grip inside the separator.                      |
| `ui-resize-handle__shield` | slot      |                                                                                                     | Viewport cover while dragging, portaled on the top layer.  |
| `data-orientation`         | attribute | `horizontal`, `vertical`                                                                            | Split direction on the split; bar direction on the handle. |
| `data-ratio`               | attribute | `equal`, `main-sidebar`, `main-rail`, `content-main`, `main-content`, `fixed-first`, `fixed-second` | Fixed track sizes.                                         |
| `data-space`               | attribute | `none`, `3xs`, `2xs`, `xs`, `sm`, `md`, `lg`, `xl`, `2xl`, `3xl`                                    | Gap between fixed tracks.                                  |
| `data-pane`                | attribute | `first`, `second`                                                                                   | The first and second pane.                                 |
| `data-grow`                | state     | `true`, `auto`, `none`                                                                              | Growth inside a flex parent.                               |
| `data-fill`                | state     | `true`                                                                                              | Takes the containing block's full block size.              |
| `data-clip`                | state     | `true`                                                                                              | Clips overflowing content.                                 |
| `data-bordered`            | attribute | `true`, `false`                                                                                     | Whether the split draws its frame.                         |
| `data-resizable`           | state     | `true`                                                                                              | The split has a separator.                                 |
| `data-resizing`            | state     | `true`                                                                                              | A pointer drag is in progress.                             |
| `data-flexible`            | state     | `true`                                                                                              | The pane that takes the space the others leave.            |
| `data-collapsed`           | state     | `true`                                                                                              | A collapsible pane is collapsed.                           |
| `data-disabled`            | state     | `true`                                                                                              | The handle ignores input.                                  |
| `data-size`                | attribute | `xs`, `sm`, `md`, `lg`                                                                              | The handle's drawn thickness.                              |
