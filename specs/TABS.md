# Tabs

`Tabs` switches between peer sections of one surface. It is a family built on React Aria's `Tabs`, `TabList`, `Tab` and `TabPanel`: `Tabs` holds the selection, `TabsList` the row (or column) of `TabsTrigger`s, and each `TabsContent` the content of the tab with the same `id`. A horizontal list that runs out of room scrolls, with optional scroll buttons, or collapses the tabs that do not fit into a "more" [Dropdown Menu](DROPDOWN-MENU.md) measured by [`useOverflowItems`](OVERFLOW-LIST.md); tabs can be removable and the list can add tabs. A list can also rename its tabs in place, reorder them by dragging and from the keyboard, and give each tab a menu of its actions, and `Tabs` can remember its selected tab through the provider's storage. Picking one of a few values of a setting is a [Segmented Choice](SEGMENTED-CHOICE.md); showing where a page sits in a hierarchy is a [Breadcrumb](BREADCRUMB.md).

Pointer ownership and drag lifecycle cleanup follow the shared [drag interaction contract](DRAG-INTERACTIONS.md).

## UIC-TABS-1 - Structure

### UIC-TABS-1.1 - Tabs, list and panels

`Tabs` shall render its root, a `TabsList` with role `tablist` named by its `aria-label` or `aria-labelledby`, one `TabsTrigger` per section with role `tab` named by its label, and the `TabsContent` of the selected tab with role `tabpanel`, labelled by its tab. Each selected tab carries `aria-selected="true"` and `aria-controls` naming its panel, including tabs and panels returned from a host component that forwards their props ([UIC-COMPOSITION-4.2](COMPOSITION.md#uic-composition-42---collection-items-behind-a-host-component)). `selectedKey` with `onSelectionChange` controls the selection and `defaultSelectedKey` sets it when uncontrolled; without either, the first enabled tab is selected. A panel whose tab is not selected unmounts, unless `shouldForceMount` keeps it mounted and inert (`data-inert`) so its content keeps its state. An inactive mounted panel shall carry `hidden` outside an exit animation. A custom `render` receives and must forward this prop. A tab list drawn again with tabs of equal props commits once: a `TabsTrigger` with equal props, counting a label made again of the same text pieces as equal, does not render again (React Aria rebuilds its collection for each item that does), no drawn tab renders again, as the tabs read React Aria's list state only when the selection, focus, the tabs or the disabled ones change, and the list's overflow measure sets no state when it finds the same answer.

Implementation: `src/components/tabs/tabs.tsx`, `src/components/tabs/tab.tsx`, `src/components/tabs/tab-list-overflow.ts`, `src/components/tabs/tab-selection.ts`
Verification: `src/components/tabs/tabs.test.tsx`, `src/components/tabs/tab-keys.test.tsx`, `e2e/tabs.spec.ts`, `e2e/tabs-composition.spec.ts`

### UIC-TABS-1.2 - Labels, icons and counts

A tab's children shall render in the `ui-tabs__label` slot, which publishes plain-text labels in `data-label` so a stylesheet can reserve the width of a heavier selected weight; the reference stylesheet lays out a label of several parts (text and marks) in one row. `icon` (an imported icon component or rendered element) draws a decorative [Icon](ICON.md) in the `ui-tabs__icon` slot before the label. `count` shows a positive whole number after the label in the `ui-tabs__count` slot, capped at `countMax` (99 by default) as `<max>+`, using a small shared Badge in `countTone` (`neutral` by default) with `countVariant` (`subtle` or `solid`; `solid` by default for a tone other than `neutral`, else `subtle`), following [Count](COUNT.md): finite, nonnegative caps round down and other caps are ignored; zero, negative and non-finite counts show nothing. The tab's accessible name is its visible text (the label, then the shown count), and its accessible description is `countLabel`, or the provider's `itemCount` text, with the full count.

Implementation: `src/components/tabs/tabs.tsx`
Verification: `src/components/tabs/tabs.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-1.3 - Selection indicator

The selected tab shall contain a selection indicator in the `ui-tabs__indicator` slot. When the selection moves, the indicator animates from the previous tab's position through any `translate` or size transition the stylesheet declares, so one bar appears to slide between tabs. A tab list that unmounts with a selected tab shall read no layout for its indicator: nothing slides from a list that is gone, so its indicators skip the measuring a slide starts from.

Implementation: `src/components/tabs/tabs.tsx`, `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/utils/use-indicator-release.ts`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tabs.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-1.4 - Orientation and sizes

`orientation` (`horizontal` by default, or `vertical`) shall lay the tabs out in a row or a column and publish `data-orientation` on the root and the list. `size` (`sm`, `md` by default, `lg`) shall publish `data-size` on the root; the reference sheet draws 30, 36 and 42 pixel tabs. In the reference sheet a row of tabs never shrinks below its tabs' height inside a tabs root whose height is set; the panel gives way instead.

Implementation: `src/components/tabs/tabs.tsx`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tabs.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-1.5 - Hooks and caller attributes

Each family member shall carry its hooks below and append the caller's `className`. `Tabs`, `TabsList`, `TabsTrigger` and `TabsContent` forward caller `data-*` attributes and `ref` to their elements; `Tabs` also forwards `id`, `TabsList` and `TabsTrigger` the ARIA labelling attributes, and `TabsTrigger` its `onContextMenu` handler, so a host can open a menu for a tab. A tab's and a panel's `id` is a `Key` (a string or a number).

Implementation: `src/components/tabs/tabs.tsx`
Verification: `src/components/tabs/tabs.test.tsx`, `e2e/tabs-composition.spec.ts`

### UIC-TABS-1.6 - Swapping elements

`Tabs`, `TabsList`, `TabsTrigger` and `TabsContent` shall take `render(props, state)`, typed `ElementRender<'div', State>`, so the caller can replace each element as [COMPOSITION.md](COMPOSITION.md) describes; the replacement receives the element's hook classes, data attributes, handlers and ref, and a library state: `TabsRenderState` and `TabsListRenderState` (`orientation`), the shared `SelectableState` for `TabsTrigger` (`isSelected`, `isHovered`, `isPressed`, `isFocused`, `isFocusVisible`, `isDisabled`) and `TabsContentRenderState` (`isFocused`, `isFocusVisible`, `isInert`, `isEntering`, `isExiting`). A tab with `href` receives an anchor's props, and its replacement renders an `<a>`.

Implementation: `src/components/tabs/tabs.tsx`, `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`
Verification: `src/components/tabs/tab-list.test.tsx`, `e2e/tabs-composition.spec.ts`

### UIC-TABS-1.7 - List variant

`TabsList`'s `variant` shall publish `data-variant` on the list: `default` (the default) or `line`, shadcn/ui's tab list variants. The variant changes no behaviour. The reference sheet already draws its tabs as a row marked by a line under the selected tab, so it draws both variants that way; a shadcn/ui-style sheet draws `default` as tabs on a muted track and `line` as the underlined row.

Implementation: `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`
Verification: `src/components/tabs/tabs.test.tsx`

### UIC-TABS-1.8 - Filling a sized container

`Tabs` shall publish `data-layout` on the root. The default `content` leaves panels sized by their contents. With `layout="fill"` the reference stylesheet fills a sized container, lets a flex child shrink in both dimensions and gives the unpadded panel the remaining space. Inactive panels kept mounted with `shouldForceMount` take up no space once any exit animation ends. Overflow scrolls inside the selected panel while the tab strip stays in place. A child that manages its own scrolling can occupy the panel's full height. See the [integration example](../docs/HOST-COMPOSITIONS.md#tabs-in-a-sized-pane).

Implementation: `src/components/tabs/tabs.tsx`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tab-removal.test.tsx`, `e2e/tabs-fill.spec.ts`

### UIC-TABS-1.9 - Status dots

A `TabsTrigger` with `status` shall draw a [Status Dot](STATUS-DOT.md) (`ui-tabs__status`, also `ui-status-dot`) in the status's `tone` (default `info`) before its icon and label, such as one for unsaved changes. The dot is hidden from assistive technology: the status's `description` is read in the tab's description, before its count.

Implementation: `src/components/tabs/tab.tsx`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tab-status.test.tsx`, `e2e/tabs.spec.ts`

## UIC-TABS-2 - Behaviour

### UIC-TABS-2.1 - Pointer and keyboard selection

Pressing a tab shall select it. Focus roves: only the selected tab is in the tab order. The arrow keys of the list's orientation (mirrored in right-to-left locales for a horizontal list) shall move to the previous or next enabled tab, wrapping at both ends, and Home and End to the first and last enabled tab. With the default `keyboardActivation="automatic"` moving focus also selects; with `manual`, Space or Enter selects the focused tab. `onSelectionChange` shall report only a selection the reader makes, from one tab of the list to another, and the tab the list selects in place of a selected tab that left (UIC-TABS-2.8): not the tab selected on mount without `defaultSelectedKey`, not a press, Space or Enter on the tab already selected, and not the first enabled tab the list picks for a `selectedKey` it never held. A controlled `selectedKey` that names no tab of the list selects no tab and reports nothing by itself; its first enabled tab takes the list's tab stop, and every tab the reader then selects is reported, so the host can repair the selection. A selection is reported to the `onSelectionChange` of the latest render, also after renders for which the tabs drew nothing again.

Implementation: `src/components/tabs/tabs.tsx`, `src/components/tabs/tab-selection.ts`
Verification: `src/components/tabs/tabs.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-2.2 - Disabled tabs

A `TabsTrigger` with `isDisabled` (or listed in `disabledKeys`) shall carry `aria-disabled="true"` and `data-disabled`, ignore presses including its close mark, and be skipped by keyboard navigation. `isDisabled` on `Tabs` disables every tab, the overflow menu (closing it if open, UIC-DROPDOWN-MENU-1.8) and reordering. Disabled states shall also refuse Delete or Backspace on a tab that already has focus. The close mark follows changes to these disabled states without removing the mark. A rerender applies the current contents of a mutable disabled-key collection; a one-shot iterator retains its keys.

Implementation: `src/components/tabs/tabs.tsx`
Verification: `src/components/tabs/tabs.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-2.3 - Tab links

A `TabsTrigger` with `href` shall render an `<a>` that keeps tab semantics. Selecting it navigates to its `href`, through the provider's `navigate` when the host sets one ([PROVIDER.md](PROVIDER.md)).

Implementation: `src/components/tabs/tabs.tsx`
Verification: `src/components/tabs/tabs.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-2.4 - Overflow

While its tabs do not fit, the list shall publish `data-overflowing`, re-measured when the list, its tabs or their content change size (also outside a render of the list, such as a count badge or an icon that loads), and when fonts load, at most once per animation frame. Whenever the selection changes, and on first render, an overflowing list shall scroll the selected tab toward its middle, clamped to the list's scroll range so the last tab ends flush with the list's end, smoothly unless the reader prefers reduced motion. A list that has no size then, as in a hidden panel, scrolls once it is shown. Positions are read in the scroller's own pixels, so this holds under an ancestor `transform: scale()` as without one.

A horizontal list with `overflow="scroll"` (the default) shall take the mouse wheel through the [scroll strip hook](SCROLL-STRIP.md), with or without scroll buttons ([UIC-TABS-2.7](#uic-tabs-27---scroll-buttons)), which only add a paging control: while its tabs do not fit, the vertical wheel scrolls it sideways (toward the inline end, leftward right to left), horizontal travel such as a trackpad swipe scrolls it as is, and it keeps the wheel at both ends so the page behind it does not scroll. A list whose tabs fit, and a wheel with Control or Meta held, leave the wheel to the page. Keyboard selection reveals the selected tab as above. The reference sheet keeps a horizontal list from scrolling vertically, so a list that fits never holds the wheel. A vertical list scrolls natively.

Implementation: `src/components/tabs/tabs.tsx`, `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/components/tabs/tab-list-overflow.ts`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tabs.test.tsx`, `src/components/tabs/tab-list.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-2.5 - Interaction states

The family shall publish its states: on the root `data-focused` and `data-focus-visible` while focus is within it and `data-disabled` while every tab is disabled; on each tab `data-selected`, `data-hovered`, `data-pressed`, `data-focused`, `data-focus-visible` and `data-disabled`; on the indicator `data-entering` and `data-exiting`; and on each panel `data-focused`, `data-focus-visible`, `data-inert` (a force-mounted panel that is not selected), `data-entering` and `data-exiting`.

Implementation: `src/components/tabs/tabs.tsx`
Verification: `src/components/tabs/tabs.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-2.6 - Overflow menu

With `overflow="menu"` a horizontal list shall sit in a `ui-tabs__bar` element (with `data-overflow="menu"`) and render only the tabs that fit, as [`useOverflowItems`](OVERFLOW-LIST.md) measures them in the bar beside a `ui-tabs__overflow` element after the list. The selected tab, then the tab with keyboard focus, always stay; the others fit from the start. The rest stay in the tabs' collection, so panels, selection and keyboard navigation still reach them: an arrow key, Home or End that moves focus to a hidden tab shows it. The overflow element holds an icon-only [Dropdown Menu](DROPDOWN-MENU.md) named by the provider's `moreItems` text with the count, listing the hidden tabs by their text (`textValue`, or a plain-text label) with their disabled state and links; choosing one selects it. The list publishes `data-overflowing` while tabs are hidden. A vertical list scrolls.

Implementation: `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/components/tabs/tab-overflow-menu.tsx`, `src/components/overflow-list/visible-collection.tsx`, `src/utils/use-overflow-items.ts`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tab-list.test.tsx`, `e2e/tabs.spec.ts`, `e2e/tabs-composition.spec.ts`

### UIC-TABS-2.7 - Scroll buttons

With `scrollButtons` a horizontal list that scrolls shall sit in a `ui-tabs__bar` element between two `ui-tabs__scroll-button` [Icon Buttons](BUTTON.md) (`data-edge` `start` and `end`), each hidden with the native `hidden` attribute while its edge hides no tabs, as the [scroll strip hook](SCROLL-STRIP.md) measures it. Pressing one scrolls the list by 80% of its visible width toward its edge. They are named by the provider's `scrollBackward` and `scrollForward` strings, draw a chevron pointing to their edge (mirrored right to left) and stay out of the tab order, since the arrow keys reach every tab. The list takes the wheel with or without them ([UIC-TABS-2.4](#uic-tabs-24---overflow)). Scrolling, and the scroll buttons showing or hiding, draws no tab again: the list hands its tabs the same actions while its options stay the same.

Implementation: `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/utils/use-scroll-strip-overflow.ts`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tab-list.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-2.8 - Removable and added tabs

With `onRemove` or `onRemoveTabs` every removable tab with an `id` (UIC-TABS-3.12) shall draw a close mark in a `ui-tabs__remove` slot and announce `Delete` in `aria-keyshortcuts` (UIC-TABS-3.6). Pressing the mark with a pointer requests removal through `onRemoveTabs` or calls `onRemove` with the tab's `id`, without selecting the tab, focusing it or following its link. Pressing the tab itself keeps normal link behaviour. The mark is hidden from assistive technology because Delete or Backspace on the focused tab does the same from the keyboard. Delete or Backspace with Alt, Control, Meta or Shift, or during a text composition, is left to the browser and the system and removes nothing. A held key asks to remove one tab. The caller removes the tab, and focus moves to a neighbouring tab. When the selected tab leaves the list, by these actions or otherwise, the list selects the tab that followed it, else the one before it (enabled tabs only), through the selection, so `onSelectionChange` reports it once whether the selection is controlled or not and its panel shows; a selected key the list never held selects the first enabled tab without reporting it (a controlled one stays, UIC-TABS-2.1). It asks once for each change of the tabs, or when a tab becomes enabled while none could stand in. When removal leaves no enabled tab and the list loses its focus, focus moves to the add button, else to the list, without scrolling the page. When a tab closes while focus is in its panel and the panel takes focus with it, focus moves to the tab selected in its place, or to the add button or the list when no enabled tab remains. Focus that the caller already moved elsewhere stays there. A list that was not holding focus takes none: hydrating a server-rendered list, whose tabs React Aria rebuilds for one commit, leaves focus where it was. With `onAdd` the list draws a `ui-tabs__add` [Icon Button](BUTTON.md) (`plus`, named by the provider's `addTab` string) after the tabs, in a `ui-tabs__bar` element, that calls it.

Implementation: `src/components/tabs/tabs.tsx`, `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/components/tabs/tab-parts.tsx`, `src/components/tabs/tab-selection.ts`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tab-list.test.tsx`, `src/components/tabs/tab-removal.test.tsx`, `e2e/tabs.spec.ts`, `e2e/tabs-fill.spec.ts`

### UIC-TABS-2.9 - Edge fades

With `showEdgeFades` enabled, a horizontal list that scrolls shall sit in a `ui-tabs__bar` element with a decorative `ui-tabs__fade` element (`data-edge` `start` or `end`, hidden from assistive technology) before and after it, each hidden with the native `hidden` attribute while its edge hides no tabs, as the [scroll strip hook](SCROLL-STRIP.md) measures it, as a scrolling [Toolbar Row](TOOLBAR-ROW.md)'s fades do. Fades are off by default. Vertical lists and lists with an overflow menu omit them. The reference sheet lays each fade over its edge of the list without moving the list or the bar's other parts, from the canvas to transparent, and lets the list glide (`scroll-behavior: smooth`) as the wheel, a scroll button or a selection moves it, unless the reader asks for reduced motion.

Implementation: `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/components/tabs/tab-list-layout.ts`, `src/components/tabs/tab-bar.tsx`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tab-list.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-2.10 - Middle click closes

A middle click on a tab that draws a close mark (UIC-TABS-2.8), on the tab or on its mark, shall request its removal as pressing the mark does, without selecting or focusing the tab and without opening a linked tab's address elsewhere; the press itself starts no scrolling mode of the browser. On a tab that cannot close, the middle button is left to the browser.

Implementation: `src/components/tabs/tab.tsx`
Verification: `src/components/tabs/tab-status.test.tsx`, `e2e/tabs.spec.ts`

## UIC-TABS-3 - Editing

### UIC-TABS-3.1 - Renaming in place

With `onRename`, double-clicking an enabled tab that has an `id`, pressing F2 on the focused tab, or choosing Rename in its menu (UIC-TABS-3.5) shall open a name field (`ui-tabs__rename-input`) named by the provider's `renameItem` string and holding the tab's text value selected; the tab publishes `data-renaming`. A tab holds no control of its own, so the field sits in a `ui-tabs__rename` element after the list, laid over the tab with an inline absolute position and the tab's measured size, in the pixels of the element it is positioned in, whatever scale an ancestor draws it at, re-measured as the list scrolls. The field keeps focus and stays editable when React Strict Mode replays its effects. Keys typed in the field never reach the list. Enter, and focus leaving the field, call `onRename` with the tab's `id` and the trimmed name when it is not blank and differs from the text value; Escape abandons the edit. Enter and Escape return focus to the tab; focus that returns to the tab from elsewhere, as a closing menu returns it, keeps the field open. An untouched field follows a name the owner changes meanwhile, and Enter or leaving it renames nothing. An Enter or Escape that an input method composition owns (pressed while it composes, or the Enter reported with key code 229 as it ends) is left to the input method and neither renames nor abandons.

Implementation: `src/components/tabs/tab-rename.tsx`, `src/utils/is-composing-key.ts`, `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/components/tabs/tab.tsx`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tab-rename.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-3.2 - Name validation

With `validateName`, the field shall check each trimmed name that is not blank and differs from the text value as it is typed, calling `validateName` with the tab's `id` and the name. A returned message marks the field `aria-invalid` (and `data-invalid`) and shows the message in a `ui-tabs__rename-error` element that describes the field; an empty result clears it. Enter on a refused name keeps the field open with its message; focus leaving the field abandons a refused name.

Implementation: `src/components/tabs/tab-rename.tsx`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tab-rename.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-3.3 - Reordering by dragging

With `reorder` (`{ onMove }`), every enabled tab that has an `id` shall drag through React Aria's drag and drop, carrying its text value as `text/plain`, and take drops of another tab of the same list on the half of it under the pointer in reading order (the top or bottom half in a vertical list). While a drag would land beside a tab, that tab publishes `data-drop-position` (`before` or `after`), and the dragged tab publishes `data-dragging`. A drop calls `reorder.onMove` with `{ key, targetKey, position }`; drops that would leave the tab where it is, drags from outside the list and drags of a disabled tab are refused, except that lists sharing the drag scope of a [Split Tabs](SPLIT-TABS.md) surface take one another's tabs (UIC-SPLIT-TABS-2.1). The list never reorders its tabs itself: the owner applies the move and renders the tabs in their new order.

Implementation: `src/components/tabs/tab-reorder.ts`, `src/components/tabs/tab.tsx`, `src/components/tabs/tab-with-actions.tsx`, `src/primitives/drag-and-drop.ts`, `labs/reference/tabs.css`
Verification: `src/components/tabs/tab-reorder.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-3.4 - Reordering by keyboard

With `reorder`, Alt+ArrowLeft and Alt+ArrowRight on the focused tab of a horizontal list (mirrored in a right-to-left locale), or Alt+ArrowUp and Alt+ArrowDown in a vertical list, shall move it one place toward the start or the end, calling `reorder.onMove` with its neighbour as `targetKey`, and keep focus on the moved tab. At either end, and on a disabled tab, the keys are claimed and nothing moves. Once the tab has its new place, a visually hidden `role="status"` region beside the list announces its name and position (the provider's `itemMoved`). The place is read from what the owner renders, so a move it turns down announces nothing.

Implementation: `src/components/tabs/tab-reorder.ts`, `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/utils/move-status.tsx`
Verification: `src/components/tabs/tab-reorder.test.tsx`, `e2e/tabs.spec.ts`, `src/utils/move-status.test.tsx`

### UIC-TABS-3.5 - Tab menu

With `getMenuItems` or `onRemoveTabs` (UIC-TABS-3.12), every enabled tab that has an `id` shall open a [Context Menu](CONTEXT-MENU.md) of the standard entries or the entries `getMenuItems(key, standard)` returns: a secondary click focuses the tab and opens it at the pointer, a long touch opens it at the touch point, and the Context Menu key or Shift+F10 below the tab; closing it returns focus to where it was. `standard` holds an entry for each action the list takes, in groups separated by rules: `rename` (the provider's `rename` string, opening the name field), `duplicate` (`duplicate`, calling `onDuplicate` with the tab's `id`), `move-backward` and `move-forward` (`moveItem` with `left` and `right`, mirrored right to left, or `up` and `down` in a vertical list; disabled at either end; calling `reorder.onMove`) and `delete` (`delete`, in the danger tone, calling `onRemove`) or the close actions of UIC-TABS-3.12. The owner returns them as they are, changed (for example disabled), reordered or with its own entries. The standard entries have the `edit`, `copy`, arrow and `delete` glyphs; `menuIcons` sets them by action name ([UIC-MENU-6.1](MENU.md#uic-menu-61---action-icon-maps)), `null` leaving an action without one, and they still act as described.

Implementation: `src/components/tabs/tab-menu.tsx`, `src/components/tabs/tab.tsx`, `src/components/tabs/tab-with-actions.tsx`, `src/components/context-menu/context-menu.tsx`
Verification: `src/components/tabs/tab-menu.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-3.6 - Announced keys

Every tab that has an `id` shall announce in `aria-keyshortcuts` the keys its list takes, in this order: `Delete` for removable tabs with `onRemove` or `onRemoveTabs`, `F2` with `onRename`, `Alt+ArrowLeft Alt+ArrowRight` (or `Alt+ArrowUp Alt+ArrowDown` in a vertical list) with `reorder`, and `Shift+F10` with `getMenuItems` or `onRemoveTabs`.

Implementation: `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/components/tabs/tab.tsx`
Verification: `src/components/tabs/tab-menu.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-3.7 - Remembered selection

With `persistKey` and no `selectedKey`, `Tabs` shall start from the selection stored under that key through the provider's storage ([PROVIDER.md](PROVIDER.md)) and store every selection, so a remounted `Tabs` restores it. With nothing stored, or an unreadable stored value, it starts from `defaultSelectedKey`; a stored key that no enabled tab has selects the first enabled tab, which is then stored. Another `persistKey` restores that key's selection. After server rendering, the tabs hydrate on the default selection and then restore the stored one ([UIC-PROVIDER-6.1](PROVIDER.md#uic-provider-61---storage-adapter)); only a stored tab other than the one shown mounts the tabs and panels again, so with nothing stored, the default tab stored, or a controlled selection, the hydrated tabs and their panels' state stay. A controlled selection is never stored.

Implementation: `src/components/tabs/tabs.tsx`
Verification: `src/components/tabs/tabs.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-3.8 - Renaming a tab that changes

An edit shall end without renaming when its tab leaves the list, turns disabled (through `Tabs` `isDisabled`, `disabledKeys` or the tab's own `isDisabled`) or its list stops taking renames (`onRename` removed), and the tab coming back does not reopen it. Focus the field held moves to the tab when it can take focus, else to the selected or first enabled tab. Enter and focus leaving the field check that the tab is still in the list and enabled before renaming, and rename with the list's current `onRename` and `validateName`.

Implementation: `src/components/tabs/tab-rename.tsx`
Verification: `src/components/tabs/tab-rename-eligibility.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-3.9 - A tab menu that stays current

An open tab menu shall follow the list as it changes: it lists the entries `getMenuItems` returns for the tab now, so an action the list stops taking leaves the menu and a move's disabled state follows the current order, and it closes once its tab leaves the list, turns disabled (through `Tabs` `isDisabled`, `disabledKeys` or the tab's own `isDisabled`) or the list no longer has a menu. A standard entry runs only while its tab is in the list and enabled, with the list's current callback, and a move is worked out from the order when it runs. An update that changes nothing the menu shows keeps it open with its focus.

Implementation: `src/components/tabs/tab-menu.tsx`, `src/components/tabs/tab-actions.ts`, `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`
Verification: `src/components/tabs/tab-menu-changes.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-3.10 - Renaming while the presentation changes

A rename shall keep its field, draft, validation message and focus when the list's presentation changes under it (`scrollButtons`, `overflow`, the presence of `onAdd`, or the `Tabs` orientation, either way), since the field keeps its place whether or not a `ui-tabs__bar` wraps the list; it follows the tab to its new place. A list with an overflow menu always keeps the tab being renamed among the tabs it shows, so a presentation change never hides it.

Implementation: `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/components/tabs/tab-bar.tsx`, `src/components/tabs/tab-rename.tsx`
Verification: `src/components/tabs/tab-rename-presentation.test.tsx`, `e2e/tabs.spec.ts`

### UIC-TABS-3.11 - Actions between tabs

`TabsList.renderAfterTab(key)` may return ordinary content after that tab. Null adds no part. Actions shall remain outside selection, panel and hidden-tab menu keys, with normal keyboard focus and an independent overflow identity. A popover, dialog or menu opened from the list, from such an action or from inside a tab, keeps its keys and focus to itself: Backspace and Delete edit its fields, and no key pressed in it removes, renames or moves a tab; a `Tabs` inside it draws its own tabs, with its own selection. The visual list retains its native geometry and key handlers. In this composition the `ui-tabs__owner` tablist shall own only the IDs of mounted native tabs through `aria-owns`, updating after late collection commits, insertion, removal and ID changes. The visual `ui-tabs__list` is a group. If every action, the selected tab and the overflow indicator cannot fit together, a horizontal menu list shall scroll with all parts mounted until enough room returns. While it scrolls it is a scroll strip like an `overflow="scroll"` list and takes the wheel the same way ([UIC-TABS-2.4](#uic-tabs-24---overflow)), in either reading direction, holding it at both ends; back in menu mode it leaves the wheel to the page. Actions shall never be hidden or enter the menu. The `data-inline-actions` bar fills the room offered by its parent row, so collapsing children does not change the room being measured. With no action content, the original tablist structure is unchanged. A render of the list whose tabs carry the same actions, including through a `renderAfterTab` written inline, draws the actions' fresh content without measuring the list again or creating new observers; one observer watches the list for its owned tab ids and one watches the bar's content for as long as each element stays.

Implementation: `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/components/tabs/tab-list-parts.tsx`, `src/components/tabs/tab-action-room.ts`, `src/components/tabs/tab-list-layout.ts`, `src/components/tabs/tab-bar.tsx`
Verification: `src/components/tabs/tab-list-parts.test.tsx`, `e2e/tabs-inline-actions.spec.ts`

### UIC-TABS-3.12 - Closing tabs together

`TabsList.onRemoveTabs` shall enable a tab menu with three standard actions in place of Delete. Their IDs are `close`, `close-others` and `close-all`, named by the provider's `close`, `closeOtherTabs` and `closeAllTabs` strings. Close has the close glyph. The other two have no default icon. The host can change the entries through `getMenuItems` and `menuIcons` as in UIC-TABS-3.5.

Each request shall call `onRemoveTabs` once with a `TabRemoval` of `{ type, key, keys }`. The action ID is `type`, the tab that opened the menu is `key`, and `keys` lists the affected original IDs in the current list order, including tabs in overflow. A direct close mark, Delete or Backspace on a tab requests `close` with that tab as `key`. If both handlers are supplied, only `onRemoveTabs` runs. The host owns the collection and applies the removal.

Only enabled tabs with an explicit `id` can be closed. A `TabsTrigger` with `isPinned` or `isRemovable={false}` keeps its selection and menu capabilities but omits its close mark and Delete shortcut and rejects all removal, including through `onRemove`. Close affects the target, Close others excludes the target and Close all includes every eligible tab. Entries with no eligible tabs are disabled. Open menus and actions use current eligibility (UIC-TABS-3.9). Selection follows UIC-TABS-2.8. If the menu's tab leaves, including after delayed confirmation, lost focus returns to the selected tab, then the add button or list when no enabled tab remains. Focus moved elsewhere stays there.

Implementation: `src/components/tabs/tab-removal.ts`, `src/components/tabs/use-tab-actions.ts`, `src/components/tabs/tab-menu.tsx`, `src/components/tabs/tab-list.tsx`, `src/components/tabs/tab-list-base.tsx`, `src/components/tabs/tab.tsx`, `src/components/tabs/tab-with-actions.tsx`, `src/components/tabs/tab-selection.ts`
Verification: `src/components/tabs/tab-removal.test.tsx`, `e2e/tabs-fill.spec.ts`

## Hooks

| Hook                     | Kind      | Values                   | Description                                                                              |
| ------------------------ | --------- | ------------------------ | ---------------------------------------------------------------------------------------- |
| `ui-tabs`                | root      | `tabs`                   | The `Tabs` element holding the list and panels.                                          |
| `ui-tabs__bar`           | slot      |                          | The element around a list with a menu, scroll buttons, edge fades or an add button.      |
| `ui-tabs__owner`         | slot      |                          | The semantic tablist owning mounted tabs when action parts are present.                  |
| `ui-tabs__action`        | slot      |                          | An ordinary action part, excluded from tab selection.                                    |
| `ui-tabs__list`          | slot      | `tabs-list`              | The visual `TabsList` (`role="group"` with actions, otherwise `tablist`).                |
| `ui-tabs__scroll-button` | slot      |                          | A scroll button beside the list (also `ui-button`).                                      |
| `ui-tabs__fade`          | slot      |                          | A decorative fade over an edge of a scrolling list that hides tabs.                      |
| `ui-tabs__overflow`      | slot      |                          | The element holding the menu of hidden tabs.                                             |
| `ui-tabs__add`           | slot      |                          | The add button (also `ui-button`).                                                       |
| `ui-tabs__tab`           | slot      | `tabs-trigger`           | One `TabsTrigger` (`role="tab"`, an `<a>` with `href`).                                  |
| `ui-tabs__indicator`     | slot      |                          | The selection indicator inside the selected tab.                                         |
| `ui-tabs__status`        | slot      |                          | A tab's status dot (also `ui-status-dot`).                                               |
| `ui-tabs__icon`          | slot      |                          | A tab's leading icon (also `ui-icon`).                                                   |
| `ui-tabs__label`         | slot      |                          | A tab's label.                                                                           |
| `ui-tabs__count`         | slot      |                          | A tab's shown count.                                                                     |
| `ui-tabs__remove`        | slot      |                          | A removable tab's close mark.                                                            |
| `ui-tabs__rename`        | slot      |                          | The element after the list laid over a tab being renamed.                                |
| `ui-tabs__rename-input`  | slot      |                          | The name field of a tab being renamed.                                                   |
| `ui-tabs__rename-error`  | slot      |                          | The message of a refused name.                                                           |
| `ui-tabs__panel`         | slot      | `tabs-content`           | One `TabsContent` (`role="tabpanel"`).                                                   |
| `data-layout`            | attribute | `content`, `fill`        | The space allocated to the list and panel on the root.                                   |
| `data-pinned`            | state     | `true`                   | A pinned tab.                                                                            |
| `data-removable`         | state     | `true`                   | A tab with a close mark.                                                                 |
| `data-size`              | attribute | `sm`, `md`, `lg`         | Tab block size, on the root.                                                             |
| `data-orientation`       | attribute | `horizontal`, `vertical` | Layout and arrow-key axis, on the root, the bar and the list (React Aria).               |
| `data-inline-actions`    | state     | `true`                   | The bar contains independent action parts; its reference layout fills the available row. |
| `data-overflow`          | attribute | `scroll`, `menu`         | What the bar's list does with tabs that do not fit.                                      |
| `data-edge`              | attribute | `start`, `end`           | The edge a scroll button or fade belongs to.                                             |
| `data-label`             | attribute |                          | A plain-text label, on the label slot.                                                   |
| `data-key`               | attribute |                          | Opaque collection key (React Aria): not the `id`, not for styling.                       |
| `data-collection`        | attribute |                          | React Aria's collection identifier on the list and tabs; not for styling.                |
| `data-overflowing`       | state     | `true`                   | The list's tabs do not fit.                                                              |
| `data-variant`           | attribute | `default`, `line`        | On the list: its chrome.                                                                 |
| `data-selected`          | state     | `true`                   | The selected tab.                                                                        |
| `data-disabled`          | state     | `true`                   | A disabled tab, or every tab on the root.                                                |
| `data-hovered`           | state     | `true`                   | Pointer over a tab.                                                                      |
| `data-pressed`           | state     | `true`                   | A tab is being pressed.                                                                  |
| `data-focused`           | state     | `true`                   | A focused tab or panel, or focus within the root.                                        |
| `data-focus-visible`     | state     | `true`                   | Keyboard focus on a tab or panel, or within the root.                                    |
| `data-inert`             | state     | `true`                   | A force-mounted panel that is not selected.                                              |
| `data-renaming`          | state     | `true`                   | A tab being renamed.                                                                     |
| `data-dragging`          | state     | `true`                   | A tab being dragged.                                                                     |
| `data-drop-position`     | state     | `before`, `after`        | The side of a tab a dragged tab would land on, in reading order.                         |
| `data-invalid`           | state     | `true`                   | The name field holds a refused name (React Aria).                                        |
| `data-entering`          | state     | `true`                   | The indicator or a panel is entering (React Aria animation hook).                        |
| `data-exiting`           | state     | `true`                   | The indicator or a panel is exiting (React Aria animation hook).                         |
