# Board

`Board` lays cards out in columns, one per value of a grouping the owner chooses (a status, a stage, an owner), optionally repeated in lanes (swimlanes) for a second grouping. Each column has a header with its title, its card count against an optional limit, a collapse toggle and optional caller actions; each lane has a header with its title, its count and a collapse toggle. Every cell (one column in one lane) is a React Aria grid list of the caller's card content. Cards move within and between cells by pointer or keyboard drag and drop and by Alt+Arrow keys, and columns reorder, each move reported as plain data for the owner to apply, as for [Tree reordering](TREE-REORDER.md) and [List View](LIST-ROW.md#uic-list-row-35---drag-and-drop). Long cells virtualize ([COLLECTIONS.md](COLLECTIONS.md)).

Pointer ownership and drag lifecycle cleanup follow the shared [drag interaction contract](DRAG-INTERACTIONS.md).

## UIC-BOARD-1 - Layout

### UIC-BOARD-1.1 - Columns, cells and cards

`Board` shall render a group named by its `aria-label` or `aria-labelledby` holding a row of column headers (`ui-board__columns`), one `ui-board__column` per entry of `columns` with its `title` in a `ui-board__column-title` slot, then a row of cells (`ui-board__cells`) with one `ui-board__cell` per column. Each cell holds a React Aria grid list (`ui-board__cards`) named by its column's title, with one `ui-board__card` row per card of the cell in the order of `items`, its content drawn by `renderCard(item, { isColumnCollapsed })` in a `ui-board__card-content` slot; a menu or popover a control in that content opened returns focus to the control as it closes, not to the card's row. `getColumn` places each item in a column (items whose column is not on the board are left out), `getTextValue` gives each card the text typeahead matches, and Enter or a press on a card calls `onAction` with its key. The board reads items only through `id`, the accessors and `renderCard`. The reference stylesheet draws each card edge to edge in its cell, so its edges line up with its column header's, collapsed columns included. The header row and the lanes sit in a `ui-board__viewport` slot, a horizontal `ScrollRegion` with the shared overlay scrollbar ([SCROLL-REGION](SCROLL-REGION.md)): the board is never wider than its container, and when its columns need more room they scroll sideways under the overlay thumb, which takes no layout room. A board in a card scrolls in its own viewport, with its own thumb.

Implementation: `src/components/board/board.tsx`, `src/components/board/board-cell.tsx`, `src/components/board/board-lane.tsx`, `src/components/board/board-column-header.tsx`
Verification: `src/components/board/board.test.tsx`, `e2e/board.spec.ts`

### UIC-BOARD-1.2 - Counts and limits

Each column header shall show its card count across lanes in a `ui-board__column-count` slot: the count alone in the provider locale's digits ([COUNT.md](COUNT.md)), or the provider's `cardCountOfLimit` string (`3/5`) for a column with a `limit`, read by assistive technology as the provider's `cardCount` string (`3 cards`, `3 cards, limit 5`, `6 cards, over the limit of 5`). A column holding more cards than its limit publishes `data-over-limit` on its header and on each of its cells.

Implementation: `src/components/board/board-column-header.tsx`, `src/components/board/use-board-model.ts`, `src/core/strings/planning.ts`, `labs/reference/board.css`
Verification: `src/components/board/board.test.tsx`, `e2e/board.spec.ts`

### UIC-BOARD-1.3 - Lanes

With `lanes`, the board shall render one group per lane (`ui-board__lane`), named by its header (`ui-board__lane-header`): a collapse toggle, the lane's `title` in a `ui-board__lane-title` slot and its card count across columns, in the provider locale's digits, in a `ui-board__lane-count` slot, read as the provider's `cardCount` string. The lane's cells follow its header, one per column, each grid list named by its column's title and the lane's title. `getLane` places each card in a lane; cards whose lane is not on the board are left out.

Implementation: `src/components/board/board-lane.tsx`, `src/components/board/board-moves.ts`
Verification: `src/components/board/board.test.tsx`, `src/components/board/board-moves.test.ts`, `e2e/board.spec.ts`

### UIC-BOARD-1.4 - Collapsing columns and lanes

Each column header and lane header shall hold an [ExpandToggle](EXPAND-TOGGLE.md) (`ui-board__column-toggle`, `ui-board__lane-toggle`) named by the provider's `collapsePanel` or `expandPanel` string with the title. A collapsed column publishes `data-collapsed` on its header and cells, and on each of its cards and their content, so a stylesheet can restyle exactly that board's cards and not those of a board nested inside one, and its cells keep their grid lists and cards mounted, in order, so collapsing and expanding keep the cards' focus and the cell's scroll position, and the stylesheet can draw a narrow column while the lanes keep their columns aligned. `renderCard` receives `isColumnCollapsed: true` for the cards of a collapsed column, so the caller can draw a shorter card; the cards stay focusable, `onAction` and moves work as in an open column, and the cell draws no add-card button and, without cards, no empty state. The reference sheet draws a collapsed cell's cards as wide as the column (44px, or the width a host sets on `ui-board__column[data-collapsed]` and `ui-board__cell[data-collapsed]`): the card's handle stacks above its content, which wraps anywhere and is clamped to three lines, so nothing overflows into the next column. A collapsed column's header compresses to its toggle: the drag handle and what `renderColumnActions` returns are not rendered (they return on expand), the title and count stay in the page visually hidden, so the title still names the cells and the count is still read, and the toggle carries a tooltip with the title and count. While the board takes column moves, the collapsed toggle takes the Alt+Arrow moves (with `aria-keyshortcuts`) and the header stays the pointer drag source, so no second control shows. The reference sheet keeps a collapsed header in the header row at an expanded header's height, 44px wide with its toggle centred, so collapsing any set of columns leaves the header row and the cells below untouched; an over-limit collapsed header keeps its warning border and wash. A collapsed lane publishes `data-collapsed` and hides its cells. The collapsed columns are controlled with `collapsedColumns` and `onCollapsedColumnsChange` or uncontrolled from `defaultCollapsedColumns`, and the collapsed lanes likewise with `collapsedLanes`, `onCollapsedLanesChange` and `defaultCollapsedLanes`. With `persistKey`, the uncontrolled collapsed columns and lanes are remembered through the provider storage adapter ([PROVIDER.md](PROVIDER.md)) under `<persistKey>:columns` and `<persistKey>:lanes`, as lists of keys in which numeric and text keys stay distinct. A stored value that is not a list of keys falls back to the default collapsed columns or lanes.

Implementation: `src/components/board/board-column-header.tsx`, `src/components/board/board-lane.tsx`, `src/components/board/use-board-collapse.ts`, `src/components/board/board-cell.tsx`
Verification: `src/components/board/board.test.tsx`, `e2e/board.spec.ts`, `src/components/board/board-collapsed.test.tsx`

### UIC-BOARD-1.5 - Empty cells

An open cell without cards shall draw a small [EmptyState](EMPTY-STATE.md) in a `ui-board__empty` slot reading `emptyState`, the same for every cell or, given as a function, for each cell by its column and lane, and the provider's `noCards` string without it (the vocabulary of [ListView](LIST-ROW.md), [Table](TABLE.md) and [Tree](TREE.md)), and its grid list publishes `data-empty`. An empty cell still takes dropped cards.

Implementation: `src/components/board/board-cell.tsx`, `src/components/board/board-empty.tsx`
Verification: `src/components/board/board.test.tsx`, `e2e/board.spec.ts`

### UIC-BOARD-1.6 - Adding cards

With `onAddCard`, every open cell shall end with a [Button](BUTTON.md) (`ui-board__add`) reading the provider's `addCard` string, described by its column's title (and its lane's), that calls `onAddCard({ column, lane })` with the cell's column key and lane key (`null` without lanes). Without `onAddCard` no button renders.

Implementation: `src/components/board/board-cell.tsx`
Verification: `src/components/board/board.test.tsx`, `e2e/board.spec.ts`

### UIC-BOARD-1.7 - Virtualized cells

`virtualized` shall render only the cards in view of each cell (plus a small buffer). Unset, a cell of more than 100 cards virtualizes by itself and the others render every card; `true` or `false` sets every cell. Keyboard navigation and drag and drop reach every card. Every cell renders its grid list through React Aria's `Virtualizer` with a list layout that measures each card from an estimate and re-measures it when its content resizes; without `virtualized` the layout renders every card. Every cell's cards take the cell's width and ask for none, virtualized or not, so columns that a stylesheet lets share the board's width narrow again with it. Turning `virtualized` on or off therefore keeps the cards that stay rendered mounted, with their focus and the state inside them, even when the items change in the same render. A virtualized cell keeps the focused card in view while cards are measured, as a measured table does ([UIC-TABLE-7.5](TABLE.md#uic-table-75---measured-rows)): a focus move scrolls to where the card was estimated to be, and each time the cell's content changes size afterwards the focused card is revealed again, until anything else scrolls (the reader, the page around the board or code) or focus leaves the cell. The measured heights stay when the cell is resized, hidden or shown again, so the card at the top of its view stays there. Each grid list publishes `data-virtualized` while it virtualizes, the root while any cell does, and the stylesheet bounds the cells' height. Each grid list sits in a `ui-board__list` frame, in both modes so the toggle keeps it mounted; a virtualized list has the shared overlay scrollbars over it in that frame: a vertical thumb, drawn only while the list's cards overflow its height, that tracks the list's own scrolling and drags it; the wheel, touch, keys and drag auto-scroll still scroll the list itself, and its native scrollbar is hidden. The wheel over a list, or its thumb, scrolls the list while it can move; elsewhere over the board, and over a list at its end, it scrolls the page, since the board's sideways viewport stops only sideways scroll chaining ([UIC-SCROLL-REGION-1.2](SCROLL-REGION.md#uic-scroll-region-12---options)).

Implementation: `src/components/board/board-cell.tsx`, `src/components/board/board-scrollbars.tsx`, `labs/reference/board.css`, `src/utils/measured-layout.ts`, `src/utils/use-focus-kept-in-view.ts`
Verification: `src/components/board/board.test.tsx`, `e2e/board.spec.ts`, `e2e/collection-focus-kept.spec.ts`, `e2e/collection-place-kept.spec.ts`, `e2e/contained-width.spec.ts`

### UIC-BOARD-1.8 - Hooks and caller attributes

`Board` shall carry the hooks below, append the caller's `className` to the root, and forward `id`, `ref`, the ARIA labelling attributes and caller `data-*` attributes to it; caller attributes never replace a hook attribute.

Implementation: `src/components/board/board.tsx`, `src/components/board/board-hooks.ts`
Verification: `src/components/board/board.test.tsx`

### UIC-BOARD-1.9 - Column actions

With `renderColumnActions`, each column header shall end with a `ui-board__column-actions` slot holding what the callback returns for that column, called with the column's own entry of `columns`; a column for which it returns `null`, `undefined` or `false`, and every column without the callback, renders no slot. The slot follows the title and count in reading and tab order and its controls stay keyboard accessible; a collapsed column renders no slot until it expands ([UIC-BOARD-1.4](#uic-board-14---collapsing-columns-and-lanes)). Pressing or activating a control in the slot never collapses the column or activates a card, and a pointer drag that starts in the slot never drags the column while the board takes column moves.

Implementation: `src/components/board/board.tsx`, `src/components/board/board-column-header.tsx`, `labs/reference/board.css`
Verification: `src/components/board/board.test.tsx`, `e2e/board.spec.ts`

### UIC-BOARD-1.10 - Header icons

A `BoardColumn` or `BoardLane` with an `icon` (an icon component or a rendered element, as `Button` takes) shall draw it as a decorative icon, hidden from assistive technology, in a `ui-board__column-icon` or `ui-board__lane-icon` slot between the collapse toggle and the title; without one no slot renders. The title alone still names the column's or lane's cells and the count reads as before. `renderColumnActions` receives the column entry with its `icon`. A collapsed column draws its icon as the collapse toggle's icon, in place of the chevron ([ExpandToggle](EXPAND-TOGGLE.md) `icon`), and renders no `ui-board__column-icon` slot; without an icon its toggle keeps the chevron. The reference sheet keeps the icon from shrinking and aligned with the title, without making the header row taller ([UIC-BOARD-1.4](#uic-board-14---collapsing-columns-and-lanes)).

Implementation: `src/components/board/board.tsx`, `src/components/board/board-column-header.tsx`, `src/components/board/board-lane.tsx`, `labs/reference/board.css`
Verification: `src/components/board/board-icons.test.tsx`, `e2e/board.spec.ts`

### UIC-BOARD-1.11 - Unchanged props render nothing

`Board` shall be memoized: when its parent renders again with props that are each the same value as before (`columns`, `items` and callbacks such as `renderCard`, `getColumn` and `getTextValue` keep their identity), no card renders again. A change inside the board, such as a moved card, a collapsed column or a drag, draws again only the cards it changes: a card's content is drawn from its item, whether its column is collapsed and `renderCard`, so content that depends on anything else needs a new `renderCard`. An array or Set prop changed in place since the last render, such as a selected key array, counts as changed ([UIC-COMPOSITION-4.1](COMPOSITION.md#uic-composition-41---library-owned-keyed-siblings)).

Implementation: `src/components/board/board.tsx`, `src/utils/memoize-collection.tsx`
Verification: `src/components/board/board.test.tsx`

## UIC-BOARD-2 - Card moves

### UIC-BOARD-2.1 - Cells from data

The board shall sort its items into cells by `getColumn` (and `getLane`), keeping their order in `items`. A cell whose items are the same, in the same order, as before a change keeps its list, so a move or a collapse builds again only the cells it changes. A move names its cell by these keys and its place by the neighbouring card, so the owner applies it to its own data.

Implementation: `src/components/board/board-moves.ts`
Verification: `src/components/board/board-moves.test.ts`

### UIC-BOARD-2.2 - Drag and drop

With `reorder` (`{ onMove, dragTrigger }`, the shared `ReorderOptions`), the reader shall move a card within its cell, to another column or to another lane by pointer drag and drop, or by keyboard and assistive technology from the card's [DragHandle](DRAG-HANDLE.md) (`ui-board__card-handle`), through React Aria's `useDragAndDrop` on every cell. Each accepted drop reports one `reorder.onMove({ key, column, lane, targetKey, position })`: the card `key` lands in the cell of `column` and `lane` (`null` without lanes), before or after the card `targetKey`, or with `targetKey: null` in a cell holding no other card. A drop on a card rather than beside it, or one that leaves the card where it is, is refused. Cards carry a media type of their own board, so another board refuses them. The dragged card publishes `data-dragging`, a cell or card under a drop `data-drop-target`, and the landing spot between cards is a `ui-board__drop-indicator` with `data-position` (`before`, `after`) and `data-drop-target`; the reference sheet draws a line only for the target one. While the board takes moves, each cell's grid list publishes `data-reordering`. Without `onMove` no card drags. A board that has not taken moves hands its cells no drag and drop hooks, so React Aria makes no drag state and a development build logs no warning about a missing drag button. The first time `onMove` is added, each cell mounts afresh with the hooks, starting its scroll position again at the top. From then on the hooks stay, disabled without `onMove`, so removing and adding `onMove` again keeps every card mounted with its focus, scroll position and selection, `data-allows-dragging` stays on the cards, and stylesheets key drag styles off `data-reordering`. `dragTrigger` sets what starts a card's pointer drag: anywhere on the card (`card`, the default) or only its drag handle (`handle`); with `handle` the card is `draggable` only while its handle is pressed, so a press elsewhere in the card, such as in a field it holds, selects text or does what the browser does with it, without dragging. A press in a text control inside a card never drags it ([UIC-DRAG-HANDLE-2.3](DRAG-HANDLE.md#uic-drag-handle-23---text-controls-and-resizers-in-draggable-rows)).

Implementation: `src/components/board/use-board-drag.ts`, `src/components/board/board-moves.ts`, `src/components/board/board-cell.tsx`, `src/utils/use-collection-drag-and-drop.ts`
Verification: `src/components/board/board.test.tsx`, `src/components/board/board-moves.test.ts`, `e2e/board.spec.ts`, `src/components/drag-handle/handle-drag-collections.test.tsx`, `src/utils/use-collection-drag-and-drop.test.tsx`

### UIC-BOARD-2.3 - Keyboard moves

With `reorder`, Alt+ArrowUp and Alt+ArrowDown on a card shall report the move past its neighbouring card in the cell, and Alt+ArrowLeft and Alt+ArrowRight (mirrored right to left) the move to the same place in the neighbouring column of its lane, collapsed or open, at the end when that cell holds fewer cards. Focus stays on the moved card once the owner renders the move, following the shared [focus request lifecycle](STEP-LIST-EDITOR.md#uic-step-list-editor-42---focus-after-an-edit); in a virtualized cell that does not render the moved card, the cell scrolls toward it until it renders and takes focus. Positions are read in the scroller's own pixels, so this holds under an ancestor `transform: scale()` as without one. At either end the chord is claimed and moves nothing. Cards publish the chords in `aria-keyshortcuts`. A text control inside a card (a field, editable content of any `contenteditable` value but `false`, or an element with role `textbox` or `combobox`) keeps its keys: the move chords, the arrow, Home, End and page keys and typed characters stop at the card's row, so neither a move, React Aria's row and grid navigation nor typeahead takes focus or the caret from the control, and the row does not prevent the control's own editing. Tab and Escape pass on to the grid. A card's row takes only the chords that come from the row itself or from a widget drawn in the card, after that widget has had them: a widget that handles a chord and calls `preventDefault` keeps it, the chords skip React Aria's row navigation so it does not move focus first, and a card of another collection drawn in the card (such as a board in a card) keeps its chords, moving on its own board or, without `onMove` there, nothing. Content a card renders in a portal is outside the row and moves no card. Once the card has its new place, a visually hidden `role="status"` region in the board announces it: the position in its cell (the provider's `itemMoved`), or its new column and the position there (`itemMovedInto`). The place is read from what the owner renders, so a move it turns down announces nothing.

Card, column and lane keys retain their primitive type; numeric `1` and text `"1"` identify separate items. Card actions, moves and focus restoration shall preserve that distinction, including keys containing whitespace. Public callbacks retain the original keys; a card's React Aria `data-key` is opaque.

Implementation: `src/components/board/board.tsx`, `src/components/board/board-moves.ts`, `src/components/board/board-cell.tsx`, `src/utils/move-status.tsx`
Verification: `src/components/board/board.test.tsx`, `src/components/board/board-moves.test.ts`, `e2e/board.spec.ts`, `src/components/board/board-collapsed.test.tsx`, `src/utils/move-status.test.tsx`

### UIC-BOARD-2.4 - Applying moves

`applyBoardMove(items, move, place)` shall return the items after a card move without changing them: the moved item, given its new cell by the owner's `place(item, { column, lane })`, lands before or after its target, or at the end without one; an unknown card leaves the items as they were. `applyColumnMove(columns, move)` shall return the columns after a column move. They suit owners that keep cards in one ordered array.

Implementation: `src/components/board/board-moves.ts`
Verification: `src/components/board/board-moves.test.ts`, `e2e/board.spec.ts`

## UIC-BOARD-3 - Column moves

### UIC-BOARD-3.1 - Dragging columns

With `onColumnMove`, each column header shall start with a drag handle (`ui-board__column-handle`, an [Button](BUTTON.md) named by the provider's `moveColumn` string with the title), and the reader shall drag a column header onto another by pointer (React Aria's `useDrag` and `useDrop`): the dragged column takes the target's slot, reported as one `onColumnMove({ key, targetKey, position })`, `after` when it comes from the start side and `before` otherwise. The dragged header publishes `data-dragging` and the header under it `data-drop-target` with `data-position`. Without `onColumnMove` no handle renders and no header drags.

Implementation: `src/components/board/board-column-header.tsx`, `src/components/board/use-board-drag.ts`, `src/components/board/board-moves.ts`
Verification: `src/components/board/board.test.tsx`, `src/components/board/board-moves.test.ts`, `e2e/board.spec.ts`

### UIC-BOARD-3.2 - Keyboard column moves

Alt+ArrowLeft and Alt+ArrowRight on a column's drag handle (mirrored right to left) shall report the move of the column one place, keeping focus on its handle once the owner renders the move; at either end they do nothing. Enter on the handle shall start a keyboard drag of the column (React Aria's drag button), which lands on the other column headers in turn as Tab moves and drops on Enter, reported as for a pointer drop. The handle publishes both chords in `aria-keyshortcuts` and is described by React Aria's drag button description, which tells the reader how to start a keyboard drag. The moved column is announced with its position among the columns, as a card is (UIC-BOARD-2.3).

Implementation: `src/components/board/board-column-header.tsx`, `src/components/board/board.tsx`, `src/components/board/board-moves.ts`, `src/utils/use-item-drag.ts`, `src/utils/move-status.tsx`
Verification: `src/components/board/board.test.tsx`, `src/components/board/board-moves.test.ts`, `e2e/board.spec.ts`, `src/utils/move-status.test.tsx`

## UIC-BOARD-4 - Accessibility

### UIC-BOARD-4.1 - Named structure

The board shall be a group, each lane a group named by its title, and each cell a grid named by its column's title (and its lane's), so a reader always knows where a card is. Counts are read as text, not as bare numbers, and collapse toggles carry `aria-expanded`. Each cell is one tab stop: the arrow keys move between its cards (React Aria) and into a card's drag handle.

Implementation: `src/components/board/board.tsx`, `src/components/board/board-lane.tsx`, `src/components/board/board-cell.tsx`, `src/components/board/board-column-header.tsx`
Verification: `src/components/board/board.test.tsx`, `e2e/board.spec.ts`

## Hooks

| Hook                        | Kind      | Values            | Description                                                                                                        |
| --------------------------- | --------- | ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| `ui-board`                  | root      |                   | The board (`role="group"`).                                                                                        |
| `ui-board__viewport`        | slot      |                   | The board's horizontal scroll region (also `ui-scroll-region`), around its rows.                                   |
| `ui-board__columns`         | slot      |                   | The row of column headers.                                                                                         |
| `ui-board__column`          | slot      |                   | A column header.                                                                                                   |
| `ui-board__column-handle`   | slot      |                   | A column's drag handle (also `ui-button`), while expanded.                                                         |
| `ui-board__column-toggle`   | slot      |                   | A column's collapse toggle (also `ui-expand-toggle`).                                                              |
| `ui-board__column-icon`     | slot      |                   | A column's decorative icon (also `ui-icon`), while expanded.                                                       |
| `ui-board__column-title`    | slot      |                   | A column's title, visually hidden while collapsed.                                                                 |
| `ui-board__column-count`    | slot      |                   | A column's card count, against its limit, visually hidden while collapsed.                                         |
| `ui-board__column-actions`  | slot      |                   | The caller's controls at the end of a column header, while expanded.                                               |
| `ui-board__lane`            | slot      |                   | A lane (`role="group"`).                                                                                           |
| `ui-board__lane-header`     | slot      |                   | A lane's header.                                                                                                   |
| `ui-board__lane-toggle`     | slot      |                   | A lane's collapse toggle (also `ui-expand-toggle`).                                                                |
| `ui-board__lane-icon`       | slot      |                   | A lane's decorative icon (also `ui-icon`).                                                                         |
| `ui-board__lane-title`      | slot      |                   | A lane's title.                                                                                                    |
| `ui-board__lane-count`      | slot      |                   | A lane's card count.                                                                                               |
| `ui-board__cells`           | slot      |                   | The row of cells of a lane, or of a board without lanes.                                                           |
| `ui-board__cell`            | slot      |                   | One column of one lane.                                                                                            |
| `ui-board__list`            | slot      |                   | A cell's grid list frame (it also publishes `data-virtualized`), holding its overlay scrollbars while virtualized. |
| `ui-board__cards`           | slot      |                   | A cell's grid list (`role="grid"`).                                                                                |
| `ui-board__card`            | slot      |                   | A card (`role="row"`).                                                                                             |
| `ui-board__card-handle`     | slot      |                   | A card's drag handle (also `ui-drag-handle`).                                                                      |
| `ui-board__card-content`    | slot      |                   | The caller's card content.                                                                                         |
| `ui-board__drop-indicator`  | slot      |                   | Where a dragged card would land, between cards.                                                                    |
| `ui-board__empty`           | slot      |                   | The empty state of a cell without cards (also `ui-empty-state`).                                                   |
| `ui-board__add`             | slot      |                   | A cell's add-card button (also `ui-button`).                                                                       |
| `data-virtualized`          | state     | `true`            | Cells render only the cards in view.                                                                               |
| `data-reordering`           | state     | `true`            | A cell's grid list while the board takes moves.                                                                    |
| `data-collapsed`            | state     | `true`            | A collapsed column (header, cells, cards and card content) or lane.                                                |
| `data-over-limit`           | state     | `true`            | A column (header and cells) holding more cards than its limit.                                                     |
| `data-dragging`             | state     | `true`            | A column header or card being dragged.                                                                             |
| `data-drop-target`          | state     | `true`            | A column header, cell, card or drop indicator under a drag.                                                        |
| `data-position`             | state     | `before`, `after` | Where a dragged column or card would land against the target.                                                      |
| `data-key`                  | state     |                   | Card: opaque collection key (React Aria); column header: its key as text.                                          |
| `data-key-identity`         | attribute |                   | On column headers and cards: JSON `[type, text]` retaining the key's primitive type.                               |
| `data-empty`                | state     | `true`            | A cell without cards (React Aria).                                                                                 |
| `data-focused`              | state     | `true`            | A cell or card has focus (React Aria).                                                                             |
| `data-focus-visible`        | state     | `true`            | A cell or card has keyboard focus (React Aria).                                                                    |
| `data-focus-visible-within` | state     | `true`            | Keyboard focus inside a card (React Aria).                                                                         |
| `data-hovered`              | state     | `true`            | Pointer over a card (React Aria).                                                                                  |
| `data-pressed`              | state     | `true`            | A card is pressed (React Aria).                                                                                    |
| `data-allows-dragging`      | state     | `true`            | React Aria's drag support, on every card: use `data-reordering`.                                                   |
| `data-layout`               | state     | `stack`           | A cell's layout (React Aria).                                                                                      |
| `data-orientation`          | state     | `vertical`        | A cell's orientation (React Aria).                                                                                 |
| `data-collection`           | state     |                   | React Aria's collection marker, on the cells' lists and cards.                                                     |
