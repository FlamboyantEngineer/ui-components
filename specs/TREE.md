# Tree

`Tree` draws a hierarchy of rows (folders and entries, categories and items) on React Aria's `Tree`. Items are plain data; render callbacks draw each row's icon, label, metadata and actions. The tree expands and collapses rows, selects (with checkboxes and propagation when asked), navigates by keyboard, follows links, can persist its expansion, loads children on demand, filters its rows by text, renames rows in place, shows loading and empty notices through [EmptyState](EMPTY-STATE.md), and can let the reader reorder rows ([TREE-REORDER.md](TREE-REORDER.md)).

## UIC-TREE-1 - Rows

### UIC-TREE-1.1 - Data-driven rows

`Tree` shall render a React Aria tree grid named by its `aria-label` or `aria-labelledby`, with one row per visible item. Children come from `getChildren` (the item's `children` by default), and `getTextValue` gives each row its accessible name and the text typeahead matches. Each row has `aria-level`, and `aria-expanded` when it has children. The caller's data stays its own: the tree reads items only through `id`, the accessors and the render callbacks. Numeric and text ids that read alike, and ids whose whitespace would normalize alike in a collection primitive, remain distinct. Only the primitive receives encoded identities; selection, expansion, actions, loading, item state and reorder callbacks retain the caller's original keys.

Library item lookups and loaded key collection shall retain reading order through iterative tree walks, with no repeated descendant-array copies. A lookup stops before reading the matched item's children.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-item.tsx`, `src/utils/walk-tree.ts`
Verification: `src/components/tree/tree.test.tsx`, `src/utils/walk-tree.test.ts`, `e2e/tree.spec.ts`

### UIC-TREE-1.2 - Row anatomy

Every row shall have the same anatomy: the drag handle (a [DragHandle](DRAG-HANDLE.md)) when the tree is reorderable, the expand button (or a spacer of the same slot when the row has no children), the selection checkbox with `checkboxSelection`, the state mark when the current or selected rows are marked by a glyph (UIC-TREE-3.7), the icon from `getIcon` (an imported icon component or rendered element, drawn as a decorative `Icon`), the label from `renderLabel` (the text value by default), the new mark on a new row (UIC-TREE-3.7), the metadata from `renderMeta`, a load error and the controls from `renderActions`. Empty callbacks render no slot. The callbacks receive the item and the row's state: `isExpanded`, `hasChildItems`, `level`, `isSelected`, `isDisabled`, `isFocusVisible`, `isCurrent` and `isNew`. Each row publishes its depth as `--ui-tree-level`, from which the stylesheet indents it.

Implementation: `src/components/tree/tree-item.tsx`, `labs/reference/tree.css`, `src/components/tree/tree-row.tsx`
Verification: `src/components/tree/tree.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-1.3 - Expand glyphs

The expand button shall draw built-in glyphs: a chevron pointing to the inline end when collapsed (`chevron-right`, or `chevron-left` right to left) and `chevron-down` when expanded, or `plus` and `minus` with `expandGlyph="plus-minus"`. The root publishes the choice as `data-expand-glyph`.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-item.tsx`, `src/components/tree/tree-row.tsx`
Verification: `src/components/tree/tree.test.tsx`

### UIC-TREE-1.4 - Leading controls

`renderLeadingActions(item, state)` shall draw the owner's controls at a row's start, in a `ui-tree__leading-actions` element after the expand button or its spacer and before the selection checkbox, marks, icon and label, such as a visibility or lock toggle. Nothing returned draws no element. They act on their own, as the trailing controls do (UIC-TREE-3.3), and focus returns to them when a menu they open closes. Labels line up when the rows of a level return controls of the same width: an owner that gives some rows fewer controls holds their place.

Implementation: `src/components/tree/tree-row.tsx`, `labs/reference/tree.css`
Verification: `src/components/tree/tree-status.test.tsx`, `e2e/tree.spec.ts`

## UIC-TREE-2 - Expansion

### UIC-TREE-2.1 - Expand and collapse

A row with children shall expand and collapse from its expand button, named by the provider's `expand` or `collapse` string together with the row's label, and from ArrowRight and ArrowLeft (React Aria). Pressing a branch row also toggles it when the tree has no selection, no `onAction` or `onItemActivate` and the row no link. Expansion is controlled with `expandedKeys` and `onExpandedChange`, or uncontrolled from `defaultExpandedKeys`.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-item.tsx`, `src/components/tree/use-tree-expansion.ts`, `src/components/tree/tree-row.tsx`
Verification: `src/components/tree/tree.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-2.2 - Children not loaded yet

`hasChildItems` shall make a row without loaded children expandable, with an expand button and `aria-expanded`, so expanding it can trigger the load. While `isItemPending` holds for an expanded row, a loading row (`ui-tree__loader`) shows below it, holding a small loading `EmptyState` (a polite status) that reads the provider's `loading` string.

Implementation: `src/components/tree/tree-item.tsx`
Verification: `src/components/tree/tree.test.tsx`

### UIC-TREE-2.3 - Persisted expansion

With `persistKey`, uncontrolled expansion shall be read from and written to the provider's storage under that key, so a remounted tree restores it. An unreadable stored value falls back to `defaultExpandedKeys`. Controlled expansion is never persisted.

Implementation: `src/components/tree/use-tree-expansion.ts`
Verification: `src/components/tree/tree.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-2.4 - Loading children on demand

With `onLoadChildren`, the loading row of an expanded row that has children but none loaded shall ask for them once it comes into view (React Aria's loading sentinel), calling `onLoadChildren(item, context)`. The owner adds the children to its items. While a returned promise is pending the loading row shows, as for `isItemPending`. A rejection shall show its message (or the provider's `actionFailed` string) in the row as an [InlineError](INLINE-ERROR.md) (`ui-tree__load-error`) whose retry button asks again. By default the row does not ask again on its own after a failure or a success. A branch that is no longer among the items is forgotten, along with any request still running for it: when a branch with its key is listed again, it asks again, and the forgotten request's success or failure changes nothing, neither marking the new branch loaded, showing its error nor ending the new branch's own request. Asking again while the current branch's request runs still asks once.

The tree and loader shall use the same top-level items on every render. If a host removes a branch from a retained array and renders, its request is aborted. A replacement with the same ID in a later render starts with no loading state or error from that request. Hosts must check `signal.aborted` before publishing a response. A `Suspense` fallback that hides the tree for a moment aborts no request.

While `onLoadChildren` is set, the loader shall index the hierarchy at most once per change of `items` or `getChildren`. Membership checks and requests use the shared index, including when several branches are already loaded and the owner refreshes the items.

Implementation: `src/components/tree/use-tree-loads.ts`, `src/components/tree/tree-item.tsx`, `src/components/tree/tree-row.tsx`, `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`
Verification: `src/components/tree/use-tree-loads.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-2.5 - Refreshing branches

`refreshOnExpand` shall request fresh children for a loaded branch each time it becomes expanded, including initial and controlled expansion. A branch the filter opens to reveal a match, hides or opens again as it clears is not refreshed, nor is its running refresh aborted; one the reader expands or collapses under a filter is. Nor is a branch refreshed that the menu's Expand all opens (UIC-TREE-3.10), since one command would request every branch at once; expanding it by hand later refreshes it. A successfully loaded empty branch can expand again when `hasChildItems` stays true. Without the option, expansion keeps the existing load-once policy. The tree's `handleRef` accepts `reloadChildren(key)` for one branch, even a collapsed one, and `reloadExpanded()` for all expanded branches. These commands never change expansion. Missing items, leaves and trees without a loader have no work to do.

The second argument of `onLoadChildren` is a `TreeLoadContext`. Its `reason` is `initial` for a visible loading sentinel, `expand` for an expansion refresh, `reload` for either handle command and `retry` for the row's Retry button. The tree joins requests for a key while a request for that branch runs. It aborts the context's `signal` when the branch disappears, the loader is removed, the tree unmounts or a branch collapses with `refreshOnExpand`. A stale completion cannot change the row's state. The owner checks the signal before publishing the result through `items`.

The branch shall keep its children visible and show `aria-busy` while refreshing. Selection and expansion follow stable keys. A failure keeps the children and shows the row's error and Retry action. Retry requests the current item and returns focus to the row when the button disappears. See [the integration example](../docs/COMPONENT-INTEGRATIONS.md#revalidate-a-branch).

Implementation: `src/utils/memoize-collection.tsx`, `src/components/tree/tree-props.ts`, `src/components/tree/use-tree-loads.ts`, `src/components/tree/use-tree-branches.ts`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-item.tsx`, `src/components/tree/tree-reveal.ts`, `src/components/tree/tree-row.tsx`
Verification: `src/components/tree/use-tree-branches.test.tsx`, `e2e/tree-actions.spec.ts`

## UIC-TREE-3 - Interaction

### UIC-TREE-3.1 - Keyboard navigation

The tree shall be one tab stop. ArrowDown and ArrowUp move between visible rows, Home and End to the first and last row, and printable keys run typeahead over the text values (React Aria).

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-aria-keys.ts`
Verification: `src/components/tree/tree.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-3.2 - Selection and disabled rows

The selection props (`selectionMode`, `selectionBehavior`, `selectedKeys`, `defaultSelectedKeys`, `disallowEmptySelection`, and `onSelectionChange` with the new `Selection`) shall select rows: selected rows carry `aria-selected` and `data-selected`. Rows in `disabledKeys` carry `aria-disabled` and `data-disabled` and cannot be selected, activated or expanded.

Initial selection and disabled key iterables are read once for the model and primitive, so a one-shot generator has the same effect as a set or array. The current contents of controlled expansion, selection and disabled key collections apply on rerender, including propagated selection; one-shot iterators retain their keys.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-aria-keys.ts`
Verification: `src/components/tree/tree.test.tsx`, `src/components/tree/tree-aria-keys.test.tsx`

### UIC-TREE-3.3 - Row actions

`onAction` shall receive the key of the row the reader activates: on press, or on Enter and double-click when selection replaces on press (React Aria). Controls from `renderActions` act on their own without selecting or activating the row, and a menu or popover one of them opened returns focus to it as it closes, not to its row.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-aria-keys.ts`
Verification: `src/components/tree/tree.test.tsx`, `src/components/tree/tree-aria-keys.test.tsx`

### UIC-TREE-3.4 - Link rows

`getHref` shall make the row itself a link: pressing it or pressing Enter navigates to the href, through the provider's `navigate` when the host set one. The row holds no link element of its own, so no link is nested in it, and it publishes `data-href`. An address that would run as script is dropped ([UIC-LINK-1.1](LINK.md#uic-link-11---element)).

Implementation: `src/components/tree/tree-item.tsx`
Verification: `src/components/tree/tree.test.tsx`

### UIC-TREE-3.5 - Current row

`currentKey` shall mark its row with `data-current` and `aria-current`: `page` on a link row and `true` otherwise.

Implementation: `src/components/tree/tree-item.tsx`
Verification: `src/components/tree/tree.test.tsx`

### UIC-TREE-3.6 - Owner keys

`onItemKeyDown` shall receive each keydown in a row, with the row's item, before the tree's own keyboard handling. When it returns `true` the tree prevents the key's default and does nothing more with it. Keys typed in an editable element inside a row (a field such as a rename field, editable content of any `contenteditable` value but `false`, or an element with role `textbox` or `combobox`) reach neither the owner hook nor reordering. Every key but Tab and Escape typed in a text control inside a row (a text input, a slider or select, a text area, editable content, or an element with role `textbox` or `combobox`) also stays with the control: neither the row's navigation, the tree's arrow keys, Home, End nor its typeahead take it.

Inside a modal, Control+Enter and Meta+Enter on a row shall reach the innermost modal's primary-action shortcut without activating or selecting the row. The owner key handler still runs first and may refuse the shortcut; a pending primary action remains unavailable. Plain Enter retains the row's action, and a tree outside a modal retains its modified-Enter behavior.

Implementation: `src/components/tree/use-tree-key-down.ts`, `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/utils/primary-action-keys.tsx`, `src/utils/text-control-keys.tsx`
Verification: `src/components/tree/tree.test.tsx`, `src/components/tree/tree-modal-keys.test.tsx`, `e2e/tree.spec.ts`, `src/utils/text-control-keys.test.tsx`

### UIC-TREE-3.7 - Row marks

`isItemNew` shall let the owner mark items as new: such a row publishes `data-new`, is described by the provider's `treeItemNew` string (`aria-description`) and draws a decorative `ui-tree__new-mark` after its label. `marks` shall choose how the stylesheet marks rows, published on the tree: `current` (`tint`, the default, `bold`, `underline`, `dot` or `caret`) as `data-current-mark`, `selected` (`tint`, the default, `dot` or `caret`) as `data-selected-mark`, and `new` (`dot`, the default, or `caret`) as `data-new-mark`. While the current or selected mark is a `dot` or `caret`, every row draws a decorative `ui-tree__state-mark` before its icon, so marking a row moves no label; the reference sheet draws the current row's glyph first and a selected row's after it, so a row both current and selected shows both. Marks change no semantics: `aria-current`, selection and the expand button are as before, and a state caret is a small filled glyph apart from the expand chevron. The reference sheet marks no state with a bar along one edge (UIC-LABS-3.1).

Implementation: `src/components/tree/tree-item.tsx`, `src/components/tree/tree-row.tsx`, `src/components/tree/use-tree-model.ts`, `labs/reference/tree.css`
Verification: `src/components/tree/tree.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-3.8 - Item activation and double-clicks

`onItemActivate(item, row)` shall follow the same activation as `onAction(key)`, passing the current item and its mounted row element before the key callback. With selection enabled and `selectionBehavior="replace"`, a mouse click selects a row and a double-click or Enter activates it. React Aria retains its touch and keyboard behavior. `onItemDoubleClick(item, event)` receives a double-click before the row's own double-click handler. Calling `event.preventDefault()` here claims that double-click. In modes that activate on a single press, the preceding clicks have already happened.

Disabled rows receive neither callback. Presses and double-clicks inside buttons, links, checkboxes, expand controls and rename fields belong to those controls. The row passed as an anchor is valid while mounted, including in a virtualized tree.

Implementation: `src/components/tree/tree-props.ts`, `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/use-tree-key-down.ts`, `src/components/tree/tree-item.tsx`, `src/components/tree/tree-row-actions.tsx`
Verification: `src/components/tree/tree-row-actions.test.tsx`, `e2e/tree-actions.spec.ts`

### UIC-TREE-3.9 - Item context menus

`itemMenu` shall supply [menu entries](MENU.md) for all rows or a function returning entries for the given item. A secondary click or long touch opens a [ContextMenu](CONTEXT-MENU.md) at the pointer. Shift+F10 or the Context Menu key opens it against the focused row. Focus enters the first available menu item and returns to the invoking row on Escape or a choice. Opening the menu preserves selection without activating the row. Disabled rows, nested controls and rows with no entries, neither the owner's nor the tree's own (UIC-TREE-3.10), keep their own menus. Adding or removing a row's menu preserves row focus. Reusing a virtualized view for a different item discards the previous item's menu and pending touch.

When the host replaces top-level commands in the same menu array and renders again, the open menu shall reflect the [current entries](MENU.md#uic-menu-11---entries-as-children-or-data). A missing command can no longer be activated. If no enabled replacement remains after the focused command leaves, the menu closes and returns focus to the row.

Choosing an entry calls `onItemMenuAction(key, item, row)` with the entry key, the current item and the row element for an anchored action. See [the integration example](../docs/COMPONENT-INTEGRATIONS.md#act-on-the-right-row).

Implementation: `src/components/tree/tree-props.ts`, `src/components/tree/tree-row-actions.tsx`, `src/components/tree/tree-item.tsx`, `src/components/menu/menu.tsx`
Verification: `src/components/tree/tree-row-actions.test.tsx`, `e2e/tree-actions.spec.ts`

### UIC-TREE-3.10 - Expand all and Collapse all

By default, while the tree has a branch, every enabled row's context menu shall end with two entries of the tree's own: Expand all and Collapse all (the provider's `expandAll` and `collapseAll` strings), after a separator when the owner's `itemMenu` gives the row entries, or alone when it gives none. Expand all expands every branch whose children are loaded, at every depth; a branch whose children are not loaded yet stays collapsed, so the command never loads children, nor refreshes them under `refreshOnExpand` (UIC-TREE-2.5). Collapse all collapses every branch, loaded or not. An entry that would change nothing is disabled: Expand all while every loaded branch is expanded, Collapse all while no branch is. When Collapse all takes the row its menu was opened on out of view, focus moves to the top-level row of that row's branch. The change goes through the tree's expansion like any other: stored for an uncontrolled tree (and persisted with `persistKey`), reported through `onExpandedChange`, and, while `filterText` filters, kept as the filter's own expansion (UIC-TREE-6.1). The entries reach neither `onItemMenuAction` nor the owner's keys; their keys (`ui-tree-expand-all`, `ui-tree-collapse-all` and the separator's `ui-tree-expansion`) are reserved in `itemMenu`. `expansionMenu={false}` leaves the menu to `itemMenu` alone.

The branches are counted from the index the tree already keeps of its items, so a tree reads each item's children once per change of its items (UIC-TREE-2.4), and a row renders again only when one of the two entries turns enabled or disabled.

Implementation: `src/components/tree/tree-props.ts`, `src/components/tree/use-tree-expansion-menu.ts`, `src/components/tree/use-tree-branches.ts`, `src/components/tree/tree-row-actions.tsx`, `src/components/tree/tree-row-states.ts`, `src/core/strings/common.ts`
Verification: `src/components/tree/tree-expansion-menu.test.tsx`, `e2e/tree-actions.spec.ts`

### UIC-TREE-3.11 - Status dots

`getStatus(item)` shall draw a [Status Dot](STATUS-DOT.md) (`ui-tree__status`, also `ui-status-dot`) in the status's `tone` (default `info`) at the row's end, after the label and metadata and before the trailing controls, such as one for unsaved changes. The dot is hidden from assistive technology; the status's `description` ends the row's `aria-description`, after the new row's description (UIC-TREE-3.7). Nothing returned draws no dot.

Implementation: `src/components/tree/tree-row.tsx`, `src/components/tree/tree-item.tsx`, `labs/reference/tree.css`
Verification: `src/components/tree/tree-status.test.tsx`, `e2e/tree.spec.ts`

## UIC-TREE-4 - States and options

### UIC-TREE-4.1 - Loading

`loadingState` (either value) shall set `data-loading` on the tree, and `aria-busy="true"` while the tree shows items; an empty loading tree is not busy, so no busy ancestor holds back its loading status. A loading tree with no items shall show one loading row holding a small loading `EmptyState` (a polite status, also `ui-tree__empty`) that reads the provider's `loading` string.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-item.tsx`
Verification: `src/components/tree/tree.test.tsx`

### UIC-TREE-4.2 - Empty

A tree with no items that is not loading shall show `emptyState` in a small empty `EmptyState` (also `ui-tree__empty`), and nothing without it. React Aria publishes `data-empty` on the tree.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-item.tsx`
Verification: `src/components/tree/tree.test.tsx`

### UIC-TREE-4.3 - Options

`size` (`sm` by default, `md`, `lg`: the row spacing), `variant` (`default`, or `picker` for a tree the reader chooses one row from; the stylesheet greys out a disabled row in either) and `wrap` (labels may wrap instead of ellipsizing) shall publish `data-size`, `data-variant` and `data-wrap` on the tree.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `labs/reference/tree.css`
Verification: `src/components/tree/tree.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-4.4 - Hooks and caller attributes

`Tree` shall carry the hooks below, append the caller's `className`, and forward `id`, `ref` and caller `data-*` attributes to the tree element.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-aria-keys.ts`
Verification: `src/components/tree/tree.test.tsx`

### UIC-TREE-4.5 - Virtualization

`virtualized` shall render the tree through React Aria's `Virtualizer` with its list layout and publish `data-virtualized` on the tree: only the visible rows in view of the tree, plus a small buffer, are in the document, at `rowHeight` pixels each (28, 32 or 40 by default at size `sm`, `md` or `lg`, also for a `rowHeight` that is not above 0, [UIC-COMPOSITION-7.1](COMPOSITION.md#uic-composition-71---sizes-and-counts)), and scrolling the tree reaches the last row. The stylesheet bounds the height of every tree, virtualized or drawn in full (`max-height: 100%` and its own scrolling, as the list view and the card grid have), so a tree scrolls in the same box before and after it crosses the threshold below, and a heading or a toolbar that stays in view belongs outside that box; without a bounded height the tree grows to its rows and follows the page's scroll. Its rows take the tree's width and ask for none (`contain: inline-size`), so the tree narrows again with the column it is in. Where the box around it takes its width from its content, as a popover does, the tree asks for 240 pixels, whatever its rows hold, and fills a wider box.

Without `virtualized`, a tree shall virtualize by itself when it holds more than 100 items at any depth, open or not, unless it renames in place (`onRename`), whose rows take the height their content needs, or wraps its labels (`wrap`) at a `rowHeight` of its own, which would clip them. Such a tree measures its rows instead of fixing their height and publishes `data-measured-rows`, so its rows keep the heights the stylesheet gives them: a row takes the size's default height until it is drawn and measured, so the page's scroll length settles as rows are drawn. The measured heights stay when the tree is resized, hidden or shown again, so the row at the top of the view stays there, and the focused row is kept in view while the rows around it are measured, until anything else scrolls or focus leaves, as in a measured table ([UIC-TABLE-7.5](TABLE.md#uic-table-75---measured-rows)). `rowHeight` fixes the rows of such a tree too. Counting stops past 100 items, and a tree that loads children ([UIC-TREE-2.4](#uic-tree-24---loading-children-on-demand)) counts by the index it already holds, so no item is read twice. `virtualized={false}` keeps every row drawn and `virtualized` forces virtualizing at a fixed row height. Crossing the threshold mounts React Aria's tree afresh and keeps focus, selection and the row at the top of the view ([UIC-TREE-4.6](#uic-tree-46---presentation-changes)). While focus is in a control of the tree, such as a field, a button, or in an overlay opened from one (a menu, a popover), crossing the threshold waits: the tree keeps the mode it has, so typed text, an open menu and the focus in it stay, and follows its count once focus lands on a row or leaves the tree. More than 1,000 items are never drawn in full to wait, and `virtualized` set by the owner applies at once. Table counts its rows the same way ([UIC-TABLE-7.3](TABLE.md#uic-table-73---virtualization)). A 1,000-row tree mounts in about a fiftieth of the time it takes to draw every row.

On the server and while hydrating, a tree that virtualizes knows no viewport, so a virtualizer would draw no row: it draws instead its first `serverRowCount` rows (20 by default: top-level items and the children of expanded ones, in reading order) in flow, without `data-virtualized`, so the first paint shows data, and virtualizes from the first client render after hydration, mounting afresh with its focus and the reader's place carried over, as crossing the threshold does ([UIC-TABLE-7.3](TABLE.md#uic-table-73---virtualization) for tables).

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/tree-virtualization.ts`, `src/components/tree/use-tree-model.ts`, `src/utils/measured-list-virtualizer.tsx`, `src/utils/measured-layout.ts`, `src/utils/use-remounted-collection.ts`, `src/utils/use-focus-kept-in-view.ts`, `src/utils/use-held-virtualization.ts`, `src/utils/walk-tree.ts`, `labs/reference/tree.css`
Verification: `src/components/tree/tree.test.tsx`, `src/utils/use-held-virtualization.test.tsx`, `src/components/tree/tree-virtualization.test.tsx`, `e2e/tree.spec.ts`, `e2e/tree-options.spec.ts`, `e2e/collection-focus-kept.spec.ts`, `e2e/collection-place-kept.spec.ts`, `src/components/tree/tree-server.test.tsx`, `e2e/contained-width.spec.ts`

### UIC-TREE-4.6 - Presentation changes

Turning `virtualized` on or off, or `filterText` going between `undefined` and a string, shall keep an uncontrolled selection without calling `onSelectionChange`, keep focus on the row or control that held it, unless focus had moved elsewhere (on the next row when that row is gone in the same change, else the one before), and keep the row at the top of the view where it is. The tree holds the selection above React Aria and always draws its text-match provider, which passes the outer one through without a filter.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-selection.ts`, `src/utils/use-carried-focus.ts`, `src/utils/use-carried-scroll.ts`
Verification: `src/components/tree/tree.test.tsx`, `src/components/tree/tree-virtualization.test.tsx`

### UIC-TREE-4.7 - Unchanged props render nothing

`Tree` shall be memoized: when its parent renders again with props that are each the same value as before (`items` and callbacks keep their identity), no row renders again. An array or Set prop changed in place since the last render, such as a selected key array, counts as changed ([UIC-COMPOSITION-4.1](COMPOSITION.md#uic-composition-41---library-owned-keyed-siblings)). The tree takes a snapshot of its top-level item identities for rendering and indexing. Replace the changed item and its ancestors when editing nested data. Measured in a production labs build, 500 open rows: rendering the parent again went from 130 to 155 ms to 0.1 ms. A change that concerns some rows renders only those rows: moving `currentKey` renders the old and the new current row, a propagated selection the rows whose mixed state flips, renaming the row renamed, and a branch's load starting or failing that branch's row. React Aria's row state (selection, expansion, focus) renders the rows whose state changed. The rows read the current row, mixed states, renaming and loads from a store they subscribe to by key, so the rows' render function, which React Aria caches every row by, keeps its identity. The store starts with the first render's states and serves them to a server render too, so a tree with rows renders on the server and hydrates without a mismatch.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/tree-item.tsx`, `src/components/tree/tree-row.tsx`, `src/components/tree/tree-row-states.ts`, `src/utils/memoize-collection.tsx`
Verification: `src/components/tree/tree.test.tsx`, `src/components/tree/use-tree-loads.test.tsx`, `src/components/tree/tree-server.test.tsx`

## UIC-TREE-5 - Checkbox selection

### UIC-TREE-5.1 - Selection checkboxes

`checkboxSelection` shall draw a [Checkbox](CHECKBOX.md) in the `ui-tree__checkbox` slot of each row, after the expand button, while the tree selects (`selectionMode` is not `none`). The checkbox reports the row's selection and toggles it (React Aria's `selection` slot); a tree that does not select draws none.

Implementation: `src/components/tree/tree-row.tsx`, `src/components/tree/tree-item.tsx`, `labs/reference/tree.css`
Verification: `src/components/tree/use-tree-selection.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-5.2 - Selection propagation

With `selectionPropagation` and multiple selection, selecting or deselecting a row shall select or deselect its loaded descendants that are not disabled, those under a disabled row included, and then each branch shall be selected exactly when all its enabled children are, a disabled child standing for the enabled rows under it. Descendants that load under a selected branch arrive selected, so a later change keeps the branch. A row that is not selected while a descendant is publishes `data-indeterminate` and its checkbox shows mixed. The tree holds the selection from `defaultSelectedKeys` unless `selectedKeys` controls it, and reports every change to `onSelectionChange` as a set of keys. In single selection `selectionPropagation` has no effect: a press selects that row alone.

Selection propagation and indeterminate-state calculations shall walk loaded hierarchies without recursive JavaScript calls, including deeply nested branches.

Implementation: `src/components/tree/use-tree-selection.ts`, `src/components/tree/tree-item.tsx`, `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`
Verification: `src/components/tree/use-tree-selection.test.tsx`, `e2e/tree.spec.ts`

## UIC-TREE-6 - Filtering

### UIC-TREE-6.1 - Filtered rows

While `filterText` is not blank, the tree shall show only the loaded rows whose text value matches it, their ancestors and their descendants. Ancestors of a match open to show it; expanding and collapsing then changes an expansion of the filter's own, and the reader's expansion returns once the filter clears. The filter's expansion keeps each row the reader expanded or collapsed under the current query and opens the ancestors of matches that arrive later, from new items or loaded children; another query, or the same query entered after the filter clears, starts again from its matches. A row matches while its text value holds every term of `filterText`, split as [Text Match](TEXT-MATCH.md) does and ignoring case and accents (`cafe` finds `Café`), as every collection filter in the library does, or while `filter(textValue, filterText)` returns true when the caller sets one. Default labels mark the terms through `TextMatch`, accents ignored there too; text in a popover, menu, dialog or drawer opened from a row is not marked.

Any query change ends that expansion session. Returning to an earlier query starts from its matches even when the reader left the intervening query's expansion alone.

Filtering shall walk loaded hierarchies without recursive JavaScript calls and evaluate the match callback once per item in preorder, including deeply nested branches.

Implementation: `src/components/tree/use-tree-filter.ts`, `src/components/tree/tree-row.tsx`, `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`
Verification: `src/components/tree/use-tree-filter.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-6.2 - Selecting all while filtered

While a filter hides rows, selecting all (Ctrl+A or Cmd+A in multiple selection) shall select the rows the filter shows, at any depth and open or not, that are not disabled, beside the rows selected already, and report them to `onSelectionChange` as a set of keys, never `'all'`, so an action on the selection never reaches a row the reader did not see. With `selectionPropagation` the shown rows are selected without cascading down to the rows the filter hides, and each branch then follows its enabled children as in [UIC-TREE-5.2](#uic-tree-52---selection-propagation): a branch with hidden children that stay unselected shows mixed. Filtered select-all visits enabled descendants of a disabled parent and skips the parent itself. It preserves earlier selections even when the host supplied `selectedKeys` as a one-shot iterator. Direct selection of a branch keeps its existing propagation rules. Without a filter, selecting all is React Aria's.

Implementation: `src/components/tree/use-tree-selection.ts`, `src/components/tree/use-tree-model.ts`
Verification: `src/components/tree/use-tree-selection.test.tsx`

## UIC-TREE-7 - Renaming

### UIC-TREE-7.1 - Renaming in place

With `onRename`, F2 on a row that `canRename` accepts (every row by default) shall replace its label with a text field (`ui-tree__rename-input`) named by the provider's `renameItem` string, holding the row's text value selected. Keys typed in the field edit it and never reach the tree. Enter, and focus leaving the field, call `onRename` with the item and the trimmed name when it is not blank and differs from the text value; Escape abandons the edit. Enter and Escape return focus to the row. An Enter or Escape that an input method composition owns (pressed while it composes, or the Enter reported with key code 229 as it ends) is left to the input method and neither renames nor abandons.

Implementation: `src/components/tree/use-tree-rename.tsx`, `src/utils/is-composing-key.ts`, `src/components/tree/use-tree-key-down.ts`, `src/components/tree/tree-row.tsx`
Verification: `src/components/tree/use-tree-rename.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-7.2 - Renaming the row as it is now

The rename shall act on the row the owner draws now, found by its key among the shown rows. An untouched field follows name changes from the owner. Enter or leaving that field closes it without submitting a rename. Once the reader types, a refresh preserves their draft. F2 opens no field on a row in `disabledKeys`. Enter, and focus leaving the field, check the row again before renaming: it must still be shown, outside `disabledKeys` and accepted by `canRename`, and `onRename` receives the current item rather than the one F2 opened. When a render leaves the open field's row disabled, outside the shown rows or refused by `canRename`, or drops `onRename`, the field closes without renaming and stays closed when `onRename` comes back; when the field held focus, focus returns to the row, or to the tree when the row takes no focus.

Implementation: `src/components/tree/use-tree-rename.tsx`, `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`
Verification: `src/components/tree/tree-rename-eligibility.test.tsx`, `e2e/tree.spec.ts`

### UIC-TREE-7.3 - Async rename feedback

When `onRename` returns a promise, the name field shall remain mounted, read-only and busy until
it settles. Further submissions shall not start another request. Success closes the field and
returns focus to its row if the field still held it. Rejection shows the error through InlineError,
marks and describes the invalid field, retains its draft and focus, and allows Enter to retry.
Focus leaving the field does not submit a rejected draft again while it is unchanged: the field
keeps its draft and error, and focus stays where it went. Leaving it after the draft changed
submits the new draft. A rename submitted by focus leaving the field that is rejected keeps the
field open with its draft and error, and does not move focus back to it; the error is announced.
A revoked edit or unmounted tree shall ignore an older request's completion. If a React `Activity` hides the tree during a pending rename, the tree closes the interrupted edit and clears its busy state. Showing the tree again displays the owner's latest name and allows F2. A `Suspense` fallback that hides the tree for a moment leaves the pending rename as it is. The host's request may still finish, so the host publishes any successful change through its items. A virtualized tree uses the host's `rowHeight`; hosts reserve enough height for an inline draft and feedback.

Implementation: `src/components/tree/use-tree-rename.tsx`, `src/components/tree/use-tree-rename-request.ts`
Verification: `src/components/tree/use-tree-rename.test.tsx`, `e2e/tree-rename-async.spec.ts`

## UIC-TREE-8 - Category sections

### UIC-TREE-8.1 - Sections under heading rows

With `getSection`, the tree shall group its top-level items into category sections: each section is a React Aria row group named by its heading row (`aria-labelledby`), whose row header holds the section's `label`. Sections come in the order of their first item, each with its items in their order; top-level items without a section show first, outside any section. Section identities are their `id`s, so two sections with the same label stay apart, and a section with no shown items is not drawn. The heading row is a structural label: it takes no focus, selection, action, expansion or typeahead, has no `aria-level`, and does not change its items' depth, so their first level is still 1. Arrow keys, Home, End and typeahead run across the sections as across one list of rows, and selecting all selects the items of every section. The tree publishes `data-sectioned`.

Filtering, expansion, selection, the current and disabled rows, loading and empty states, lazy children, wrapping, row metadata and actions work as in a tree without sections; a section whose items the filter hides is not drawn. A virtualized tree gives a heading row the row height. A sectioned tree does not reorder: `reorder` is ignored while `getSection` is set.

Implementation: `src/components/tree/tree.tsx`, `src/components/tree/use-tree-model.ts`, `src/components/tree/tree-section.tsx`, `labs/reference/tree.css`
Verification: `src/components/tree/tree-sections.test.tsx`, `e2e/tree-sections.spec.ts`

## UIC-TREE-9 - Revealing rows by id

### UIC-TREE-9.1 - Tree handle

`handleRef` shall receive a `TreeHandle` ([UIC-COLLECTIONS-1.6](COLLECTIONS.md#uic-collections-16---revealing-items-by-key)) whose `revealKey(id)` scrolls the row with that id into view with the nearest scroll, leaving focus where it is, and whose `focusKey(id)` also focuses it, so the arrow keys continue from there. Both resolve `{ found: true }` once the row is in view. Ids keep their type, so `2` and `"2"` reveal different rows. The handle is separate from `ref`, which keeps the tree element.

Implementation: `src/components/tree/tree-reveal.ts`, `src/utils/use-collection-handle.ts`
Verification: `src/components/tree/tree-reveal.test.tsx`, `e2e/tree-reveal.spec.ts`

### UIC-TREE-9.2 - Rows the tree does not show

A row the tree does not show shall resolve `{ found: false, reason }`: `missing` when no loaded item has the id (children not loaded yet included), `filtered` when the filter hides it, and `collapsed` when a collapsed ancestor holds it; the ancestors a filter reveals count as expanded. A row the tree shows but could not draw in time ([UIC-TREE-9.3](#uic-tree-93---virtualized-rows)), as in a hidden panel, resolves `not-drawn`, never `missing`. Revealing and focusing never expand rows or load children. The caller can request children separately ([UIC-TREE-2.5](#uic-tree-25---refreshing-branches)) and reveal again. Lookup walks loaded descendants iteratively and stops when it finds the requested row, including under a collapsed ancestor.

Implementation: `src/components/tree/tree-reveal.ts`
Verification: `src/components/tree/tree-reveal.test.tsx`

### UIC-TREE-9.3 - Virtualized rows

A virtualized tree shall reveal a row it has not drawn by scrolling itself to the row's place in React Aria's list layout and waiting up to eight frames for the row, as a table does ([UIC-TABLE-19.3](TABLE.md#uic-table-193---virtualized-rows)), with what is around the tree scrolled instead when the tree grows to its rows; a tree that unmounts meanwhile resolves `unmounted`.

Implementation: `src/utils/use-collection-handle.ts`, `src/components/tree/tree-reveal.ts`
Verification: `src/components/tree/tree-reveal.test.tsx`, `e2e/tree-reveal.spec.ts`

## UIC-TREE-10 - New items

### UIC-TREE-10.1 - The new item's row

While the owner holds a `draft` (`TreeDraft`), the tree shall draw a row for an item that is not there yet: first under the row `parentId` names, or without one first in the tree, also in an empty tree, which then shows no empty notice, and under a row without children. The row sits at its parent's level plus one and holds the draft's `icon` where rows have theirs and a field for the name, drawn as the rename field ([UIC-TREE-7.1](#uic-tree-71---renaming-in-place)), named by `label` and hinted by `placeholder`. It is named by `label` and publishes `data-draft`; it is no item of the owner's: the arrow keys, typeahead and selection pass it, and it reads as enabled.

Implementation: `src/components/tree/tree-draft.tsx`, `src/components/tree/tree-item.tsx`, `src/components/tree/tree-section.tsx`, `src/components/tree/tree-aria-keys.ts`, `labs/reference/tree.css`
Verification: `src/components/tree/tree-draft.test.tsx`, `e2e/tree-draft.spec.ts`

### UIC-TREE-10.2 - Opening the way to it

A new draft, and one that moves under another parent, shall open its parent and every row above it in the reader's expansion (`onExpandedChange`), scroll into view and take the focus with its text (`defaultText`, empty by default) selected, in a virtualized tree too and also when a menu that started it gives the focus back to its row a moment later. Under a filter the way to it shows, with its parent open, although nothing there matches, and it stays as the filter changes or clears. A virtualized tree keeps what the reader typed while the row is out of view.

Implementation: `src/components/tree/use-tree-draft-focus.ts`, `src/components/tree/use-tree-filter.ts`
Verification: `src/components/tree/tree-draft.test.tsx`, `e2e/tree-draft.spec.ts`

### UIC-TREE-10.3 - Creating and cancelling

Enter in the field shall report `onDraftAction({ type: 'create', name })` with the trimmed name; a blank name reports nothing, and no key typed there reaches the tree. Escape reports `{ type: 'cancel' }`, and so does a parent that closes or leaves the items after it opened. `buttons` (`{ create, cancel }`, their accessible names) adds a check and a cross after the field that do the same; the check is disabled while the name is blank. Focus that leaves the row ends nothing. When the owner drops the draft while its field has the focus, the focus goes to the parent's row, or to the first row for a draft at the top.

Implementation: `src/components/tree/tree-draft.tsx`, `src/components/tree/use-tree-draft-focus.ts`, `src/components/tree/use-tree-key-down.ts`
Verification: `src/components/tree/tree-draft.test.tsx`, `e2e/tree-draft.spec.ts`

### UIC-TREE-10.4 - A refused name

An owner that refuses the name keeps the draft with an `error`: the message shall show under the field as an alert (the rename error's look), the field is marked invalid, described by it and takes the focus again, from the check too. Typing hides the message; Enter reports again even while it shows, and the owner's error shows again after the next report.

Implementation: `src/components/tree/tree-draft.tsx`
Verification: `src/components/tree/tree-draft.test.tsx`

## Hooks

| Hook                       | Kind      | Values                                      | Description                                                                    |
| -------------------------- | --------- | ------------------------------------------- | ------------------------------------------------------------------------------ |
| `ui-tree`                  | root      |                                             | The tree grid element.                                                         |
| `ui-tree__section`         | slot      |                                             | A category section's row group (UIC-TREE-8.1).                                 |
| `ui-tree__section-header`  | slot      |                                             | A category section's heading row.                                              |
| `ui-tree__item`            | slot      |                                             | A row.                                                                         |
| `ui-tree__drag-handle`     | slot      |                                             | The row's drag handle, in a reorderable tree (also `ui-drag-handle`).          |
| `ui-tree__expand`          | slot      |                                             | The expand button of a row with children.                                      |
| `ui-tree__expand-spacer`   | slot      |                                             | Holds the expand button's place in a row without children.                     |
| `ui-tree__leading-actions` | slot      |                                             | The row's leading controls (UIC-TREE-1.4).                                     |
| `ui-tree__checkbox`        | slot      |                                             | The row's selection checkbox (also `ui-checkbox`).                             |
| `ui-tree__state-mark`      | slot      |                                             | Holds the current and selected rows' glyph marks, in every row (UIC-TREE-3.7). |
| `ui-tree__icon`            | slot      |                                             | The row icon (also `ui-icon`).                                                 |
| `ui-tree__label`           | slot      |                                             | The row label.                                                                 |
| `ui-tree__new-mark`        | slot      |                                             | The glyph after a new row's label.                                             |
| `ui-tree__rename-input`    | slot      |                                             | The name field of a row being renamed, inside its label.                       |
| `ui-tree__rename-error`    | slot      |                                             | The failed rename's inline feedback.                                           |
| `ui-tree__draft-buttons`   | slot      |                                             | The create and cancel buttons of a new item's row (UIC-TREE-10.3).             |
| `ui-tree__meta`            | slot      |                                             | Secondary text after the label.                                                |
| `ui-tree__load-error`      | slot      |                                             | Why the row's children failed to load, with a retry (also `ui-inline-error`).  |
| `ui-tree__status`          | slot      |                                             | The row's status dot (also `ui-status-dot`, UIC-TREE-3.11).                    |
| `ui-tree__actions`         | slot      |                                             | The row's trailing controls.                                                   |
| `ui-tree__drop-indicator`  | slot      |                                             | The line where a dragged row would land, between rows.                         |
| `ui-tree__loader`          | slot      |                                             | The loading row below an expanded row whose children are loading.              |
| `ui-tree__empty`           | slot      |                                             | The empty tree's notice (also `ui-empty-state`).                               |
| `data-size`                | attribute | `sm`, `md`, `lg`                            | Row spacing.                                                                   |
| `data-variant`             | attribute | `default`, `picker`                         | Navigation tree or picker.                                                     |
| `data-expand-glyph`        | attribute | `chevron`, `plus-minus`                     | The expand button's glyphs.                                                    |
| `data-current-mark`        | attribute | `tint`, `bold`, `underline`, `dot`, `caret` | How the current row is marked.                                                 |
| `data-selected-mark`       | attribute | `tint`, `dot`, `caret`                      | How selected rows are marked.                                                  |
| `data-new-mark`            | attribute | `dot`, `caret`                              | The glyph of a new row.                                                        |
| `data-wrap`                | state     | `true`                                      | Labels may wrap.                                                               |
| `data-virtualized`         | state     | `true`                                      | Only the rows in view render.                                                  |
| `data-measured-rows`       | state     | `true`                                      | A tree that virtualizes by itself measures each row's height.                  |
| `data-reordering`          | state     | `true`                                      | The tree reorders its rows now (`reorder` is set).                             |
| `data-sectioned`           | state     | `true`                                      | Top-level rows are grouped in category sections (`getSection` is set).         |
| `data-invalid`             | state     | `true`                                      | The inline rename was refused (React Aria Input).                              |
| `data-loading`             | state     | `true`                                      | Items are loading.                                                             |
| `data-current`             | state     | `true`                                      | The current row.                                                               |
| `data-new`                 | state     | `true`                                      | A row the owner marks as new.                                                  |
| `data-draft`               | state     | `true`                                      | The row of a new item, not there yet (UIC-TREE-10.1).                          |
| `data-indeterminate`       | state     | `true`                                      | A row that is not selected while some of its descendants are.                  |
| `data-position`            | attribute | `before`, `after`                           | Which side of its row a drop indicator stands for.                             |
| `--ui-tree-level`          | property  |                                             | A row's (or loading row's) depth, from 1, for indentation.                     |
| `data-empty`               | state     | `true`                                      | The tree has no items (React Aria).                                            |
| `data-focused`             | state     | `true`                                      | The tree, a row or a button has focus (React Aria).                            |
| `data-focus-visible`       | state     | `true`                                      | Keyboard focus (React Aria).                                                   |
| `data-selection-mode`      | state     | `single`, `multiple`                        | The selection mode (React Aria).                                               |
| `data-allows-dragging`     | state     | `true`                                      | React Aria's drag support, on the tree and rows: use `data-reordering`.        |
| `data-drop-target`         | state     | `true`                                      | The tree, a row or a drop indicator is the current drop target.                |
| `data-expanded`            | state     | `true`                                      | An expanded row (React Aria).                                                  |
| `data-has-child-items`     | state     | `true`                                      | A row with children (React Aria).                                              |
| `data-level`               | state     |                                             | A row's depth, from 1 (React Aria).                                            |
| `data-selected`            | state     | `true`                                      | A selected row (React Aria).                                                   |
| `data-disabled`            | state     | `true`                                      | A disabled row or button (React Aria).                                         |
| `data-hovered`             | state     | `true`                                      | Pointer over a row or button (React Aria).                                     |
| `data-pressed`             | state     | `true`                                      | A row or button is pressed (React Aria).                                       |
| `data-dragging`            | state     | `true`                                      | The row being dragged (React Aria).                                            |
| `data-href`                | state     |                                             | A link row's destination (React Aria).                                         |
| `data-key`                 | state     |                                             | Opaque collection key (React Aria): not the `id`, not for styling.             |
| `data-collection`          | state     |                                             | React Aria's collection id on the tree and its rows; not for styling.          |
