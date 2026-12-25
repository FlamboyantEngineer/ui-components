# List Row

`List` and `ListRow` draw a native list of rows for generic lists: search results, recent items, notifications, file lists. Each row has one primary control (a link, a button or a focusable read-only body) holding its text, and optional controls before and after it. The list keeps a single tab stop and moves focus between rows with the arrow keys. `ListRowContent` draws a row's text alone, for an element that is itself the link. `ListView` with `ListViewItem` and `ListViewSection` draws the same rows on React Aria's grid list, for collections the reader selects, reorders, searches by typing or scrolls through at length.

## UIC-LIST-ROW-1 - List

### UIC-LIST-ROW-1.1 - Native list

`List` shall render a `<ul>` named by its `aria-label` or `aria-labelledby`, and each `ListRow` an `<li>`. Primary controls keep their native semantics: a link row's primary control is a link, an action row's a button, and a read-only row's a focusable element with no role.

Implementation: `src/components/list-row/list-row.tsx`
Verification: `src/components/list-row/list-row.test.tsx`, `e2e/list-row.spec.ts`

### UIC-LIST-ROW-1.2 - One tab stop

Exactly one enabled row's primary control shall be in the tab sequence: the first row until focus enters the list, then the enabled row that last held focus, including focus on one of its leading or trailing controls. Focus on a disabled row's leading or trailing control leaves the tab stop where it was, and when the tab stop's row is disabled or removed it moves to a neighbouring enabled row. Moving focus between rows shall re-render only the row losing the tab stop and the row taking it.

Implementation: `src/components/list-row/list-row.tsx`, `src/components/list-row/use-list-navigation.ts`
Verification: `src/components/list-row/list-row.test.tsx`, `e2e/list-row.spec.ts`

### UIC-LIST-ROW-1.3 - Arrow navigation

ArrowDown and ArrowUp on a primary control shall move focus to the next or previous enabled row in document order, and Home and End to the first or last, without wrapping and without activating anything. Disabled rows are skipped. Keys pressed with a modifier, and keys pressed in leading or trailing controls, keep their ordinary behaviour.

Implementation: `src/components/list-row/list-row.tsx`, `src/components/list-row/use-list-navigation.ts`
Verification: `src/components/list-row/list-row.test.tsx`, `e2e/list-row.spec.ts`

### UIC-LIST-ROW-1.4 - Boundary and requested focus

ArrowUp on the first row shall call `onNavigatePastStart` when it is set, so an associated search field can take focus back. `handleRef` shall receive `focusFirst()`, which focuses the first enabled row in the current document order, after keyed reorders included.

Implementation: `src/components/list-row/list-row.tsx`, `src/components/list-row/use-list-navigation.ts`
Verification: `src/components/list-row/list-row.test.tsx`

### UIC-LIST-ROW-1.5 - Focus recovery

When the row holding focus is removed, focus shall move to the nearest remaining row, preferring the next row at equal distance. A row whose primary control is replaced (an action row becoming read-only while it is renamed, and back) keeps focus on its new primary control. Focus that has left the list, including a blur with no related target or the list's owner window losing focus, cancels the recovery. Window blur cancels it even when the browser still names a row's primary or trailing control as its active element. Returning to the window alone does not restore recovery ownership; focusing a row again does. A removed tab-stop row leaves a remaining row in the tab sequence. Focus is read through open shadow roots, so this holds for a list inside one.

Implementation: `src/components/list-row/list-row.tsx`, `src/components/list-row/use-list-navigation.ts`, `src/utils/focus-target.ts`
Verification: `src/components/list-row/list-row.test.tsx`, `src/components/list-row/use-list-navigation.test.tsx`, `e2e/list-row.spec.ts`

### UIC-LIST-ROW-1.6 - Pending and dividers

`loadingState` (either `loading` or `loadingMore`) shall set `aria-busy="true"` and `data-loading` on the list. `divided` shall publish `data-divided`, from which the stylesheet draws dividers between rows.

Implementation: `src/components/list-row/list-row.tsx`, `labs/reference/list-row.css`
Verification: `src/components/list-row/list-row.test.tsx`, `e2e/list-row.spec.ts`

### UIC-LIST-ROW-1.7 - List hooks and caller attributes

`List` shall carry the hooks below, append the caller's `className`, and forward `id`, `ref`, caller `data-*` attributes and the other native list props ([UIC-COMPOSITION-2.4](COMPOSITION.md#uic-composition-24---native-props-of-containers): all of them but `dangerouslySetInnerHTML`) to the `<ul>`. A caller's key and blur handlers run before the list's own; arrow navigation skips a key whose default the caller prevented.

Implementation: `src/components/list-row/list-row.tsx`
Verification: `src/components/list-row/list-row.test.tsx`

### UIC-LIST-ROW-1.8 - Separator

`ListSeparator` shall render an empty `<li aria-hidden="true">` between rows of a `List`, carrying `ui-list__separator` (shadcn/ui's item separator) and the caller's `className` and native props. It is decorative: a list holds only list items, so it takes no `separator` role, and assistive technology passes over it. Row keys skip it, since it has no primary control. The reference sheet draws it as a one-pixel rule.

Implementation: `src/components/list-row/list-row.tsx`, `labs/reference/list-row.css`
Verification: `src/components/list-row/list-row.test.tsx`

## UIC-LIST-ROW-2 - Row

### UIC-LIST-ROW-2.1 - Primary control

A row with `href` shall render its primary control as a link, published as `data-kind="link"`. A row with `onPress` and no `href` shall render a React Aria button that runs `onPress` on click, Enter and Space (`action`). A row with neither shall render a focusable read-only element that offers no command (`static`).

Implementation: `src/components/list-row/list-row.tsx`
Verification: `src/components/list-row/list-row.test.tsx`, `e2e/list-row.spec.ts`

### UIC-LIST-ROW-2.2 - One link, nothing nested

A link row shall render exactly one link, holding the row's icon, title and meta, with no interactive element inside it. Trailing content shall render after the primary control as its sibling, never inside it. `ListRowContent` shall draw the same text with no control at all, for use inside an element that is itself the link or button.

Implementation: `src/components/list-row/list-row.tsx`
Verification: `src/components/list-row/list-row.test.tsx`, `e2e/list-row.spec.ts`

### UIC-LIST-ROW-2.3 - Links through the provider

A link row shall render its link through the provider's link renderer with `href`, `target` and `rel`; `target="_blank"` adds `noopener` and `noreferrer` to the caller's `rel`, as a [Link](LINK.md#uic-link-22---new-tabs) does. `onPress` shall run when the link is followed and `onAuxPress` on a middle-button click. The row never cancels a click, so modifier clicks keep their browser behaviour.

Implementation: `src/components/list-row/list-row.tsx`
Verification: `src/components/list-row/list-row.test.tsx`, `e2e/list-row.spec.ts`

### UIC-LIST-ROW-2.4 - Row text

A row shall draw its `title` and, when it has content, its `meta` below it. An `icon` (an imported icon component or rendered element) shall be drawn through `Label`, beside both lines and taking the row's free width; it takes precedence over `leading`, decorative media drawn before the text and hidden from assistive technology.

Implementation: `src/components/list-row/list-row.tsx`
Verification: `src/components/list-row/list-row.test.tsx`

### UIC-LIST-ROW-2.5 - Current row

`isCurrent` shall set `aria-current="page"` on a link row's link and `aria-current="true"` on other primary controls, and publish `data-current` on the row.

Implementation: `src/components/list-row/list-row.tsx`
Verification: `src/components/list-row/list-row.test.tsx`

### UIC-LIST-ROW-2.6 - Disabled row

`isDisabled` shall publish `data-disabled` on the row, render a link row without its link, disable an action row's button, and leave the row out of the tab sequence and arrow navigation.

Implementation: `src/components/list-row/list-row.tsx`
Verification: `src/components/list-row/list-row.test.tsx`

### UIC-LIST-ROW-2.7 - Tone

`tone` (`neutral`, `danger`) shall publish `data-tone` on the row, `neutral` when unset, for semantic emphasis such as an overdue item.

Implementation: `src/components/list-row/list-row.tsx`, `labs/reference/list-row.css`
Verification: `src/components/list-row/list-row.test.tsx`

### UIC-LIST-ROW-2.8 - Row hooks and caller attributes

`ListRow` and `ListRowContent` shall carry the hooks below, append the caller's `className`, and forward `id`, caller `data-*` attributes and the other native props ([UIC-COMPOSITION-2.4](COMPOSITION.md#uic-composition-24---native-props-of-containers): all of them but `dangerouslySetInnerHTML`) to their root. The component's own attributes win over caller attributes of the same name.

Implementation: `src/components/list-row/list-row.tsx`
Verification: `src/components/list-row/list-row.test.tsx`

### UIC-LIST-ROW-2.9 - Reference layout

The reference sheet shall keep the title and the meta on one line each, ellipsized, and move trailing content below the text when the row is too narrow for both.

Implementation: `labs/reference/list-row.css`
Verification: `e2e/list-row.spec.ts`

### UIC-LIST-ROW-2.10 - Variant and size

`variant` shall publish `data-variant` on the row: `default` (the default, a plain row), `outline` (a bordered row) or `muted` (a row on a muted fill), shadcn/ui's item variants. `size` shall publish `data-size`: `xs`, `sm` or `md` (the default), the row's padding and text size. The reference sheet draws `outline` with a border and rounded corners, `muted` with the muted fill, and smaller padding and text for `sm` and `xs`.

Implementation: `src/components/list-row/list-row.tsx`, `labs/reference/list-row.css`
Verification: `src/components/list-row/list-row.test.tsx`

### UIC-LIST-ROW-2.11 - Header and footer

`header` shall render a `ui-list-row__header` line before the primary control, and `footer` a `ui-list-row__footer` line after the trailing controls, shadcn/ui's item header and footer. Both sit outside the primary control, so a link row's link holds only the row text, and neither renders when empty. The reference sheet gives each the row's full width.

Implementation: `src/components/list-row/list-row.tsx`, `labs/reference/list-row.css`
Verification: `src/components/list-row/list-row.test.tsx`

### UIC-LIST-ROW-2.12 - Leading media kind

`leadingVariant` shall publish `data-variant` on `ui-list-row-content__leading`: `default` (the default, media as given), `icon` (a small glyph in a framed square) or `image` (a cropped square thumbnail), shadcn/ui's item media variants. The reference sheet sizes the `image` square with the row size.

Implementation: `src/components/list-row/list-row-content.tsx`, `labs/reference/list-row.css`
Verification: `src/components/list-row/list-row.test.tsx`

### UIC-LIST-ROW-2.13 - Controls before the primary control

`leadingControls` shall render a `ui-list-row__leading-controls` slot before the primary control, as its sibling and never inside it, so a row can put a control such as a visibility switch in front of its name. The controls come before the primary control in reading and tab order: Tab moves from them to the row's primary control when it is the tab stop. The slot does not render when empty. `leading` stays decorative media inside the primary control. The reference sheet mirrors the trailing slot: the controls sit 4px apart, 8px from the row's start and 8px from the primary control (in the shadcn/ui sheet 8px apart, 12px from the start and the row's 10px gap from the text, 10px and 8px at the extra small size), and stay beside the text in a narrow row.

Implementation: `src/components/list-row/list-row.tsx`, `labs/reference/list-row.css`, `labs/shadcn/list-row.css`
Verification: `src/components/list-row/list-row.test.tsx`, `e2e/list-row.spec.ts`

## UIC-LIST-ROW-3 - List view

### UIC-LIST-ROW-3.1 - Grid list of rows

`ListView` shall render React Aria's `GridList` in its `stack` layout with the `ui-list-view` root, named by its `aria-label` or `aria-labelledby`, and `ListViewItem` a `GridListItem` (`ui-list-view-item`, keyed by its `id`) whose cell holds the row text drawn by `ListRowContent` (`title`, `meta`, `icon`, `leading`) followed by `trailing` controls in the `ui-list-view-item__trailing` slot. A menu or popover a trailing control opened returns focus to that control as it closes, not to its row. Rows come from `ListViewItem` and `ListViewSection` children, or from `items` with a function in `children` that draws one per item and redraws them when `dependencies` change. The list is one tab stop: ArrowDown and ArrowUp move between rows, Home and End to the first and last, and Enter or a press calls `onAction` with the row's key or follows the item's `href` (React Aria); an address that would run as script is dropped ([UIC-LINK-1.1](LINK.md#uic-link-11---element)). A text control inside a row's `trailing` controls (a text input, a slider or select, a text area, editable content, or an element with role `textbox` or `combobox`) keeps every key but Tab and Escape: the arrow keys, Home, End and typed characters move its caret or change its value, and neither the row's navigation between its controls, the list's arrow keys nor its typeahead take them; Tab and Escape still reach the list. A string `title` is the item's `textValue` unless one is given. `divided` publishes `data-divided` and the item's `tone` (`neutral` by default, `danger`) `data-tone`, as on `List` and `ListRow`.

IDs on `ListViewItem` and `ListViewSection`, including IDs inferred from dynamic items, retain their primitive type: numeric `1` and text `'1'` remain distinct, as do text IDs differing only by whitespace. Selection, action and reorder callbacks report the original IDs. Internally encoded collection IDs keep React keys and accessibility references unique. A `ListViewItem` or `ListViewSection` rendered through a host component that forwards its props, as a child or for each of `items`, keeps its `id` ([UIC-COMPOSITION-4.2](COMPOSITION.md#uic-composition-42---collection-items-behind-a-host-component)): selection, disabled keys and callbacks reach it by that `id`.

Implementation: `src/components/list-row/list-view.tsx`, `labs/reference/list-row.css`, `src/utils/text-control-keys.tsx`
Verification: `src/components/list-row/list-view.test.tsx`, `e2e/list-row.spec.ts`, `src/utils/text-control-keys.test.tsx`

### UIC-LIST-ROW-3.2 - Typeahead

Typing printable characters while a row has focus shall move focus to the next row whose text value starts with the typed text (React Aria). Characters typed in a text control inside a row are its own and never move focus (UIC-LIST-ROW-3.1).

Implementation: `src/components/list-row/list-view.tsx`, `src/utils/text-control-keys.tsx`
Verification: `src/components/list-row/list-view.test.tsx`, `e2e/list-row.spec.ts`, `src/utils/text-control-keys.test.tsx`

### UIC-LIST-ROW-3.3 - Selection

The selection props (`selectionMode`, `selectionBehavior`, `selectedKeys`, `defaultSelectedKeys`, `onSelectionChange` with the new `Selection`, `disallowEmptySelection`, `disabledKeys`) shall select rows: selected rows carry `aria-selected` and `data-selected`, and a multiple-selection list `aria-multiselectable`. While the list selects with toggles (`selectionBehavior="toggle"`, the default), each row draws a selection [Checkbox](CHECKBOX.md) before its text in the `ui-list-view-item__checkbox` slot, which reports and toggles the row's selection; with `replace` no checkbox draws and a press replaces the selection. The list holds an uncontrolled selection itself, so turning `reorder` or `virtualized` on or off never resets it to `defaultSelectedKeys` or reports a change, and the row that held focus takes it again once the list redraws, unless focus moved elsewhere.

One-shot generators supplied for selected, initial or disabled keys keep their values across unrelated rerenders. Controlled updates preserve the primitive's range-selection anchor; mutable Sets and arrays still reflect membership changes.

Implementation: `src/components/list-row/list-view.tsx`, `src/utils/automatic-virtualization.ts`, `src/utils/use-carried-scroll.ts`, `labs/reference/list-row.css`
Verification: `src/components/list-row/list-view.test.tsx`, `e2e/list-row.spec.ts`

### UIC-LIST-ROW-3.4 - Sections and sticky headers

`ListViewSection` shall render a React Aria `GridListSection` (`ui-list-view-section`, a `rowgroup` named by its header, keyed by its `id`, which a row may share) whose first row is a `GridListHeader` holding its `title` (`ui-list-view-section__header`), followed by its children or the rows a function in `children` draws from its `items`. Arrow keys move across sections from row to row, skipping headers. `stickyHeaders` shall publish `data-sticky-headers` on the list, from which the stylesheet keeps the header of the section in view at the top of the scrolling list; the reference sheet does so.

Implementation: `src/components/list-row/list-view.tsx`, `labs/reference/list-row.css`
Verification: `src/components/list-row/list-view.test.tsx`, `e2e/list-row.spec.ts`

### UIC-LIST-ROW-3.5 - Drag and drop

With `reorder`, the reader shall reorder rows by drag and drop, by pointer or by keyboard from a row's drag handle (React Aria's `useDragAndDrop`), and each drop shall report one `reorder.onMove({ keys, targetKey, position })` with `position` `before` or `after`. The list never reorders its rows itself: the owner applies the move and renders the new order. A drop on a row, or beside one of the dragged rows, is refused. While the list reorders, it publishes `data-reordering` and each row draws a [DragHandle](DRAG-HANDLE.md) in the `ui-list-view-item__drag-handle` slot first; the dragged row carries `data-dragging`, and the landing spot between rows is a `ui-list-view__drop-indicator` row with `data-position` (`before`, `after`) and `data-drop-target`. A keyboard drag mounts an indicator at every landing spot; the reference sheet draws a line only for the one with `data-drop-target`, a rounded 2px line inset from the edges that takes no space and stays inside the scrolling list. A list without `reorder` draws no drag affordance and no row is draggable. A list that has not reordered hands React Aria no drag and drop hooks, so it makes no drag state, its rows carry no `data-allows-dragging` and a development build logs no warning about a missing drag button. The first time `reorder` turns on, the list mounts afresh with the hooks: selection is kept and focus returns to the row that held it, while the list's own scroll position starts again at the top. From then on the hooks stay, disabled while the list does not reorder, so turning `reorder` off and on again keeps every row mounted with its focus, scroll position and selection, `data-allows-dragging` stays on the rows, and stylesheets key reordering styles off `data-reordering`. The list keeps the caller's `aria-describedby` first, before any description React Aria adds, such as its long-press hint on a touch screen. Rows in `disabledKeys` when the drop lands, including rows disabled after the drag started, are left out of the move, and a drop with no row left reports nothing. `reorder.dragTrigger` sets what starts a row's pointer drag: anywhere on the row (`row`, the default) or only its drag handle (`handle`); with `handle` the row is `draggable` only while its handle is pressed, so a press elsewhere in the row, such as in a trailing field, does not drag it. A press in a text control inside a row never drags it ([UIC-DRAG-HANDLE-2.3](DRAG-HANDLE.md#uic-drag-handle-23---text-controls-and-resizers-in-draggable-rows)).

Implementation: `src/components/list-row/list-view.tsx`, `src/utils/use-reorder-drag-and-drop.ts`, `src/utils/use-collection-drag-and-drop.ts`, `src/utils/use-kept-collection-attributes.ts`, `labs/reference/list-row.css`
Verification: `src/components/list-row/list-view.test.tsx`, `e2e/list-row.spec.ts`, `src/components/drag-handle/handle-drag-collections.test.tsx`, `src/utils/use-collection-drag-and-drop.test.tsx`, `src/utils/use-kept-collection-attributes.test.tsx`

### UIC-LIST-ROW-3.6 - Long and incrementally loaded lists

`virtualized` shall render the list through React Aria's `Virtualizer` with its list layout: only the rows in view, plus a small buffer, are in the document, at `rowHeight` pixels each (48 by default, and for a `rowHeight` that is not above 0, [UIC-COMPOSITION-7.1](COMPOSITION.md#uic-composition-71---sizes-and-counts); section headers and the loading row take the same height). The list publishes `data-virtualized`. Its rows take the list's width and ask for none, so the list narrows again with the column it is in; where the box around it takes its width from its content, as a popover does, the list asks for 240 pixels, whatever its rows hold. Without `virtualized`, a list shall virtualize by itself when it draws more than 100 rows from `items` (an array, a Set or another collection that can be read again; a one-shot iterator is not counted, since counting would use it up), counting the rows of each section an item draws when `getSectionItems` returns them and each item as one row otherwise, ([automatic virtualization](TABLE.md#uic-table-73---virtualization), the threshold every collection shares) and has no `stickyHeaders`, whose headers stay in view only while every row is drawn; rows given as elements are not counted, so such a list keeps drawing every row. A list that virtualizes by itself measures its rows, again whenever one changes size by itself (an image that loads, a part of the row that opens), taking `rowHeight` (48 by default) as their estimate, and publishes `data-measured-rows`, so its rows keep the heights the stylesheet gives them, and keeps the focused row in view while rows are measured, as a measured table does ([UIC-TABLE-7.5](TABLE.md#uic-table-75---measured-rows)): each time the content changes size after a focus move, the focused row is revealed again until anything else scrolls (the reader, the page around the list or code) or focus leaves; the measured heights stay when the list is resized, hidden or shown again, so the row at the top of the view stays there; `rowHeight` fixes them again. `virtualized={false}` keeps every row drawn. On the server and while hydrating, where no viewport is known, a list that virtualizes draws the first 20 rows of its `items` in flow, without `data-virtualized` (whole sections until they hold 20 rows), so the first paint shows data, and virtualizes from the first client render after hydration ([UIC-TABLE-7.3](TABLE.md#uic-table-73---virtualization)); rows given as elements, or by an iterator that can be read only once, are drawn from that render on. A virtualized list without a bounded height grows to its rows and follows the page's scroll. Crossing the threshold mounts the list afresh and keeps focus on the row or control that held it (on the next row when that row is gone in the same change, else the one before), the selection and the row at the top of the view. While focus is in a control of the list, such as a field, a button, or in an overlay opened from one (a menu, a popover), crossing the threshold waits: the list keeps the mode it has, so typed text, an open menu and the focus in it stay, and follows its count once focus lands on a row or leaves the list. More than 1,000 rows are never drawn in full to wait, and `virtualized` set by the owner applies at once. `onLoadMore` shall be called when the end of the rows scrolls into view while `loadingState` is unset, through React Aria's `GridListLoadMoreItem` after the rows (`ui-list-view__loader`), virtualized or not; while `loadingState` is `loadingMore` or `loading`, the loading row shows a small loading [EmptyState](EMPTY-STATE.md) (a polite status) reading the provider's `loading` string, alone in place of the empty state while there are no rows ([UIC-COLLECTIONS-1.2](COLLECTIONS.md#uic-collections-12---loading-more-inside-a-collection)). `emptyState` shows the empty list while no loading state is set, and the list publishes `data-empty`.

Implementation: `src/components/list-row/list-view.tsx`, `src/utils/use-list-virtualization.ts`, `src/utils/measured-list-virtualizer.tsx`, `labs/reference/list-row.css`, `src/utils/measured-layout.ts`, `src/utils/use-remounted-collection.ts`, `src/utils/use-focus-kept-in-view.ts`, `src/utils/use-held-virtualization.ts`
Verification: `src/components/list-row/list-view.test.tsx`, `src/components/list-row/list-view-server.test.tsx`, `src/utils/use-held-virtualization.test.tsx`, `src/utils/use-carried-focus.test.tsx`, `src/components/transfer-list/transfer-list.test.tsx`, `e2e/list-row.spec.ts`, `e2e/collection-focus-kept.spec.ts`, `e2e/collection-place-kept.spec.ts`, `e2e/contained-width.spec.ts`

### UIC-LIST-ROW-3.7 - Unchanged props render nothing

`ListView` shall be memoized: when its parent renders again with props that are each the same value as before (`items`, the row render function and callbacks keep their identity), no row renders again. An array or Set prop changed in place since the last render, such as a selected key array, counts as changed ([UIC-COMPOSITION-4.1](COMPOSITION.md#uic-composition-41---library-owned-keyed-siblings)). Rows passed as child elements are new elements on every parent render, so only a list built from `items` and a stable render function skips the render. A selection or a focus move draws no row's text, icon or trailing content again.

Implementation: `src/components/list-row/list-view.tsx`, `src/utils/memoize-collection.tsx`
Verification: `src/components/list-row/list-view-memo.test.tsx`

## UIC-LIST-ROW-4 - Row controls

### UIC-LIST-ROW-4.1 - Leading row controls

Row checkboxes and drag handles precede all content in a horizontal row, vertically centered beside the title, metadata, icons and trailing actions. The reference stylesheet applies flex layout to the row itself because React Aria's generated grid cell uses display: contents. This stays true in narrow panes and during selection or dragging.

Implementation: `labs/reference/list-row.css`
Verification: `e2e/list-row.spec.ts`

## Hooks

| Hook                             | Kind      | Values                        | Description                                                        |
| -------------------------------- | --------- | ----------------------------- | ------------------------------------------------------------------ |
| `ui-list`                        | root      | `item-group`                  | The `<ul>`.                                                        |
| `ui-list__separator`             | slot      | `item-separator`              | A rule between rows (`ListSeparator`).                             |
| `data-divided`                   | state     | `true`                        | Dividers between rows requested.                                   |
| `data-loading`                   | state     | `true`                        | Rows are loading or updating.                                      |
| `ui-list-row`                    | root      | `item`                        | The `<li>`.                                                        |
| `ui-list-row__primary`           | slot      |                               | The link, button or read-only body holding the row text.           |
| `ui-list-row__header`            | slot      | `item-header`                 | The line before the primary control.                               |
| `ui-list-row__leading-controls`  | slot      |                               | Leading controls, before the primary control.                      |
| `ui-list-row__trailing`          | slot      | `item-actions`                | Trailing controls, after the primary control.                      |
| `ui-list-row__footer`            | slot      | `item-footer`                 | The line after the trailing controls.                              |
| `data-kind`                      | attribute | `link`, `action`, `static`    | What the primary control is.                                       |
| `data-tone`                      | attribute | `neutral`, `danger`           | Semantic emphasis.                                                 |
| `data-variant`                   | attribute | `default`, `outline`, `muted` | Row chrome.                                                        |
| `data-size`                      | attribute | `xs`, `sm`, `md`              | Row padding and text size.                                         |
| `data-current`                   | state     | `true`                        | The current row.                                                   |
| `data-disabled`                  | state     | `true`                        | Disabled row, or the disabled action button (React Aria).          |
| `data-hovered`                   | state     | `true`                        | Pointer over an action row's button (React Aria).                  |
| `data-pressed`                   | state     | `true`                        | An action row's button is pressed (React Aria).                    |
| `data-focused`                   | state     | `true`                        | An action row's button has focus (React Aria).                     |
| `data-focus-visible`             | state     | `true`                        | An action row's button has keyboard focus (React Aria).            |
| `ui-list-row-content`            | root      |                               | The row text: leading media or icon, title and meta.               |
| `ui-list-row-content__leading`   | slot      | `item-media`                  | Decorative leading media.                                          |
| `data-variant`                   | attribute | `default`, `icon`, `image`    | What the leading media is, on the leading slot.                    |
| `ui-list-row-content__text`      | slot      | `item-content`                | The title and meta lines (the `Label` label with `icon`).          |
| `ui-list-row-content__title`     | slot      | `item-title`                  | The title line.                                                    |
| `ui-list-row-content__meta`      | slot      | `item-description`            | The meta line.                                                     |
| `ui-list-view`                   | root      |                               | The grid list (`role="grid"`).                                     |
| `ui-list-view__drop-indicator`   | slot      |                               | Where dragged rows would land, between rows.                       |
| `ui-list-view__loader`           | slot      |                               | The loading row after the rows while more load.                    |
| `data-sticky-headers`            | state     | `true`                        | Section headers stay in view while their rows scroll.              |
| `data-reordering`                | state     | `true`                        | The list reorders its rows now (`reorder` is set).                 |
| `data-virtualized`               | state     | `true`                        | Only the rows in view render.                                      |
| `data-measured-rows`             | state     | `true`                        | A list that virtualizes by itself measures each row's height.      |
| `data-position`                  | attribute | `before`, `after`             | Which side of its row a drop indicator stands for.                 |
| `ui-list-view-item`              | root      |                               | A row (`role="row"`).                                              |
| `ui-list-view-item__drag-handle` | slot      |                               | The row's drag handle (also `ui-drag-handle`).                     |
| `ui-list-view-item__checkbox`    | slot      |                               | The selection checkbox (also `ui-checkbox`).                       |
| `ui-list-view-item__trailing`    | slot      |                               | Trailing controls, after the row text.                             |
| `ui-list-view-section`           | root      |                               | A section of rows (`role="rowgroup"`).                             |
| `ui-list-view-section__header`   | slot      |                               | The section's header row.                                          |
| `data-selected`                  | state     | `true`                        | A selected row (React Aria).                                       |
| `data-selection-mode`            | state     | `single`, `multiple`          | The list's selection mode, on rows (React Aria).                   |
| `data-allows-dragging`           | state     | `true`                        | React Aria's drag support, on every row: use `data-reordering`.    |
| `data-dragging`                  | state     | `true`                        | A row being dragged (React Aria).                                  |
| `data-drop-target`               | state     | `true`                        | The list, a row or a drop indicator is the drop target.            |
| `data-focus-visible-within`      | state     | `true`                        | Keyboard focus inside a row (React Aria).                          |
| `data-layout`                    | state     | `stack`                       | The list's layout (React Aria).                                    |
| `data-orientation`               | state     | `vertical`                    | The list's orientation (React Aria).                               |
| `data-empty`                     | state     | `true`                        | The list has no rows (React Aria).                                 |
| `data-collection`                | state     |                               | React Aria's collection marker, on the list and its rows.          |
| `data-href`                      | state     |                               | A link row's address (React Aria).                                 |
| `data-key`                       | state     |                               | Opaque collection key (React Aria): not the `id`, not for styling. |
