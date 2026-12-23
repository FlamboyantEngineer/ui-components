# Split Tabs

`SplitTabs` shows tabs in views that sit side by side or stacked, so two or more tabs can be read at once. Each view is a [Tabs](TABS.md) row with the panel of its selected tab; views are divided by the window splitters of a resizable [Split View](SPLIT-VIEW.md). A tab drags to another view, onto the left, right, top or bottom edge of a view to split it, or along its own row to reorder it, and each tab's menu does the same from the keyboard. The layout is plain data the host can store, and the pure functions that change it are exported for hosts that open, close or place tabs themselves.

Pointer ownership and drag lifecycle cleanup follow the shared [drag interaction contract](DRAG-INTERACTIONS.md).

## UIC-SPLIT-TABS-1 - Layout

### UIC-SPLIT-TABS-1.1 - Views and splits

A layout shall be a tree of `SplitTabsNode`s: a view (`{ type: 'group', id, tabs, selectedKey }`) holding the keys of its tabs in order, or a split (`{ type: 'split', id, orientation, children, sizes }`) of two or more nodes side by side (`horizontal`) or stacked (`vertical`), with each child's share in percent (equal shares by default). Ids are unique in the layout and a tab key belongs to one view. `SplitTabs` shall draw a view as a `ui-split-tabs__group` element holding a `Tabs` with `layout="fill"` whose list holds one `TabsTrigger` per key, labelled by `renderTab(key)`, and a `ui-split-tabs__body` element holding the selected tab's `TabsContent`, filled by `renderPanel(key)`. A view's selected tab is its `selectedKey` when it holds that key, else its first tab. A split is drawn as a resizable `SplitView` (`ui-split-tabs__split`, with `data-orientation`) with one percent pane per child, whose element id starts with an id of the surface's own, so surfaces whose layouts share ids give the page no element id twice. A pane may shrink to 10 percent, or to half an equal share in a split of more than five; dragging a separator resizes the panes live and reports the new shares once the drag ends.

Implementation: `src/components/split-tabs/split-tabs.tsx`, `src/components/split-tabs/split-tabs-group.tsx`, `src/components/split-tabs/split-tabs-layout.ts`, `labs/reference/split-tabs.css`
Verification: `src/components/split-tabs/split-tabs.test.tsx`, `e2e/split-tabs.spec.ts`

### UIC-SPLIT-TABS-1.2 - Controlled and uncontrolled layout

`layout` with `onLayoutChange` shall control the layout; without `layout` the surface keeps its own, starting from `defaultLayout` (one empty view by default). Every selection, move, resize and removal reports the whole new layout through `onLayoutChange`; a move that changes nothing reports nothing.

Implementation: `src/components/split-tabs/split-tabs.tsx`
Verification: `src/components/split-tabs/split-tabs.test.tsx`

### UIC-SPLIT-TABS-1.3 - Naming the views

`aria-label` shall name the tab list of a lone view. With several views, each list is named by the provider's `viewOfViews` text with the label, the view's place in reading order (from 1) and the number of views (`Notes, view 2 of 3`).

Implementation: `src/components/split-tabs/split-tabs-group.tsx`, `src/core/strings/common.ts`
Verification: `src/components/split-tabs/split-tabs.test.tsx`

### UIC-SPLIT-TABS-1.4 - Layout functions

The package shall export the pure functions the surface uses, each returning a new layout and leaving its argument as it was: `moveSplitTab(layout, { key, drop })` moves a tab to `drop` (beside a tab: `{ type: 'tab', targetKey, position }`; at the end of a view: `{ type: 'group', groupId }`; into a new view on one side of a view: `{ type: 'split', groupId, orientation, position }`) and selects it where it lands; `canMoveSplitTab` tells whether a move changes anything; `removeSplitTabs(layout, keys)` drops tabs; `selectSplitTab(layout, key)` selects a tab in its view; `resizeSplitTabs(layout, { id, sizes })` sets a split's shares; `listSplitTabsGroups` lists the views in reading order and `findSplitTabsGroup` finds the view holding a key. A view that loses its selected tab selects the tab after it, else the one before. A view left without tabs closes and its share goes to the child before it (after it, for the first child); a split left with one child is replaced by that child, and a split inside a split of the same orientation is folded into it, scaling its shares. The root view stays when its last tab leaves, so a layout always has a view. Splitting a view gives the new view and the old one half of the old view's room each, in a new split of the asked orientation. A move that changes nothing (an unknown key or landing, a tab dropped where it is, the only tab of a view split off its own view, a tab moved to the view it is in) returns the layout itself.

Implementation: `src/components/split-tabs/split-tabs-layout.ts`
Verification: `src/components/split-tabs/split-tabs-layout.test.ts`

### UIC-SPLIT-TABS-1.5 - Views stay mounted

A view shall stay mounted, with what its panel holds (typed text, focus, scroll positions), for as long as its id is in the layout: splitting it or another view, closing or folding its neighbours, and moving other tabs leave the panel of a tab that stays in its view as it was. Each view is drawn once, in a `ui-split-tabs__view` element of its own, which the tree of splits holds in a `ui-split-tabs__slot` element and which moves to the view's new slot when the tree changes, with `moveBefore` where the browser has it, so frames and media go on too. A tab that moves to another view mounts its panel there. Selecting another tab mounts that tab's own panel, so tabs whose `renderPanel` returns the same component share none of its state. Only hydrating a server-rendered page mounts the views once more.

Implementation: `src/components/split-tabs/split-tabs-views.ts`, `src/components/split-tabs/split-tabs.tsx`, `labs/reference/split-tabs.css`
Verification: `src/components/split-tabs/split-tabs-views.test.tsx`, `e2e/split-tabs.spec.ts`

## UIC-SPLIT-TABS-2 - Moving tabs

### UIC-SPLIT-TABS-2.1 - Dragging between views

Every tab shall drag as a reorderable tab ([UIC-TABS-3.3](TABS.md#uic-tabs-33---reordering-by-dragging)). The lists of one surface share a drag scope: a list takes drops of a tab dragged from another list of the surface beside any of its tabs, on the half under the pointer, and the surface moves the tab there (`{ type: 'tab' }`). A tab dragged within its own list reorders as in Tabs. Lists outside a surface still refuse tabs from other lists.

Implementation: `src/components/split-tabs/split-tabs-group.tsx`, `src/components/tabs/tab-actions.ts`, `src/components/tabs/tab-reorder.ts`
Verification: `src/components/split-tabs/split-tabs.test.tsx`, `e2e/split-tabs.spec.ts`

### UIC-SPLIT-TABS-2.2 - Dropping on a view's body

A view's body shall take a dragged tab of the surface in one of five zones: within a quarter of its width or height from an edge, the nearest such edge (`left`, `right`, `top`, `bottom`), elsewhere the `center`. The center moves the tab to the end of the view; an edge splits the view, putting the tab in a new view on that side (left and right follow the reading direction: in a right-to-left locale the left edge places the new view after). While a drop there would move the tab, the view publishes `data-drop-zone` with the zone and the body holds a decorative `ui-split-tabs__drop-indicator` element (hidden from assistive technology) with `data-zone`, which the reference sheet draws over the half of the body the new view would take, or the whole body for the center. A zone whose move changes nothing takes no drop and shows nothing.

Implementation: `src/components/split-tabs/split-tabs-drop.ts`, `src/components/split-tabs/split-tabs-group.tsx`, `labs/reference/split-tabs.css`
Verification: `src/components/split-tabs/split-tabs.test.tsx`, `e2e/split-tabs.spec.ts`

### UIC-SPLIT-TABS-2.3 - Moving from the tab menu

Every tab's menu ([UIC-TABS-3.5](TABS.md#uic-tabs-35---tab-menu)) shall add, after the list's own entries and a rule, `split-right` (the provider's `splitView` with `right`, or `left` in a right-to-left locale) and `split-down` (`splitView` with `down`), which put the tab in a new view after its own, beside it or below it, and with several views `move-previous-view` and `move-next-view` (`moveToView`), which move it to the end of the view before or after its own in reading order. An entry whose move changes nothing is disabled. A tab that moves to another view takes focus there once the menu has closed.

Implementation: `src/components/split-tabs/split-tabs-menu.ts`, `src/components/split-tabs/split-tabs.tsx`
Verification: `src/components/split-tabs/split-tabs.test.tsx`, `e2e/split-tabs.spec.ts`

### UIC-SPLIT-TABS-2.4 - Closing tabs

With `onRemove`, tabs shall be closable as with `TabsList.onRemoveTabs` ([UIC-TABS-3.12](TABS.md#uic-tabs-312---closing-tabs-together)): their close mark, Delete, and the Close, Close others and Close all entries remove the tabs from the layout, closing views they empty, and then call `onRemove` with the removed keys. A view without tabs draws no tab list, as a list needs tabs, and shows `emptyState` in a `ui-split-tabs__empty` element; its body still takes dragged tabs. When closing tabs empties a view and focus goes with it, focus moves to the selected tab of the view before it (after it, for the first view), or to the body of the empty view that stays, which takes focus (`tabindex="-1"`) while it has no tabs. A layout from the host that closes the view holding focus moves it the same way, or, when another view took its tabs, to that view's selected tab. Focus elsewhere stays there.

Implementation: `src/components/split-tabs/split-tabs.tsx`, `src/components/split-tabs/split-tabs-group.tsx`
Verification: `src/components/split-tabs/split-tabs-views.test.tsx`, `src/components/split-tabs/split-tabs.test.tsx`

### UIC-SPLIT-TABS-2.5 - Selecting and sizing

Selecting a tab shall set its view's `selectedKey`. `size` sets every view's tab size as `Tabs` `size` does. The root takes the caller's `className`, `id`, `data-*` attributes and `ref`.

Implementation: `src/components/split-tabs/split-tabs.tsx`, `src/components/split-tabs/split-tabs-group.tsx`
Verification: `src/components/split-tabs/split-tabs.test.tsx`

## Hooks

| Hook                            | Kind      | Values                                     | Description                                            |
| ------------------------------- | --------- | ------------------------------------------ | ------------------------------------------------------ |
| `ui-split-tabs`                 | root      |                                            | The surface's `<div>`.                                 |
| `ui-split-tabs__split`          | slot      |                                            | A split of views, a resizable Split View.              |
| `ui-split-tabs__slot`           | slot      |                                            | A view's place in the tree, holding its element.       |
| `ui-split-tabs__view`           | slot      |                                            | A view's own element, which moves between slots.       |
| `ui-split-tabs__group`          | slot      |                                            | A view: its tabs and its body.                         |
| `ui-split-tabs__body`           | slot      |                                            | A view's panel area, which takes dragged tabs.         |
| `ui-split-tabs__empty`          | slot      |                                            | The empty state of a view without tabs.                |
| `ui-split-tabs__drop-indicator` | slot      |                                            | Where a dragged tab would land in a view's body.       |
| `data-orientation`              | attribute | `horizontal`, `vertical`                   | A split's direction.                                   |
| `data-drop-zone`                | state     | `center`, `left`, `right`, `top`, `bottom` | The zone of a view's body a dragged tab would land in. |
| `data-zone`                     | attribute | `center`, `left`, `right`, `top`, `bottom` | The zone the drop indicator marks.                     |
