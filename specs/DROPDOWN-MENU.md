# Dropdown Menu

`DropdownMenu` is a button that opens a menu: a `Button` with a caret, or a `Button`, as the trigger of a React Aria `MenuTrigger`, and a `Menu` in a `MenuPopover` ([MENU.md](MENU.md)). React Aria wires the popup attributes, focus and keyboard behaviour, so hosts need not build their own menu buttons. With `onPress` it is a split button: a primary action beside a chevron that opens the menu.

## UIC-DROPDOWN-MENU-1 - Trigger

### UIC-DROPDOWN-MENU-1.1 - Button trigger

`DropdownMenu` shall draw a `Button` ([BUTTON.md](BUTTON.md)) whose label is `label`, with `icon` as its start icon and, unless `showCaret` is false, a `chevron-down` caret in the button's end icon slot carrying `ui-dropdown-menu__caret`. The button also carries `ui-dropdown-menu`, and takes `variant` (`secondary` by default), `size` (`md` by default) and `isDisabled`.

Implementation: `src/components/dropdown-menu/dropdown-menu.tsx`, `labs/reference/dropdown-menu.css`
Verification: `src/components/dropdown-menu/dropdown-menu.test.tsx`, `e2e/dropdown-menu.spec.ts`

### UIC-DROPDOWN-MENU-1.2 - Icon trigger

With `iconOnly`, `DropdownMenu` shall draw a `Button` ([BUTTON.md](BUTTON.md)) showing `icon` (`more` by default), named by `label`, which must then be text, with `variant` `ghost` by default and no caret.

Implementation: `src/components/dropdown-menu/dropdown-menu.tsx`
Verification: `src/components/dropdown-menu/dropdown-menu.test.tsx`, `e2e/dropdown-menu.spec.ts`

### UIC-DROPDOWN-MENU-1.3 - Popup wiring

The trigger shall carry React Aria's `aria-haspopup`, `aria-expanded` and, while open, `aria-controls` naming the menu, which the trigger labels unless `aria-label` or `aria-labelledby` names it, through an id the menu and its trigger share from the first render, so a trigger that mounts disabled and is enabled later (a toolbar loading its document) still names its menu. It publishes `data-open` while the menu is open, and opens it on press, Enter or Space and on Arrow Down or Arrow Up, which focus the first or last item. `isOpen` with `onOpenChange` controls the open state and `defaultOpen` sets it uncontrolled. A menu the caller opens, by `isOpen` or `defaultOpen`, takes focus itself, or its first or last item when `autoFocus` is `first` or `last`, as a key the caller handles opening it would.

Implementation: `src/components/dropdown-menu/dropdown-menu.tsx`
Verification: `src/components/dropdown-menu/dropdown-menu.test.tsx`, `e2e/dropdown-menu.spec.ts`

### UIC-DROPDOWN-MENU-1.4 - Menu

Opening the menu shall keep the page scrollable and its scrollbar present, as a `MenuPopover` does ([UIC-MENU-4.3](MENU.md#uic-menu-43---popover)): the menu follows the trigger as the page scrolls, and scrolling an element that holds the trigger closes it. The menu shall draw `children` or `items` like `Menu`, pass `onAction`, the selection props, `disabledKeys`, `shouldCloseOnSelect`, `isFilterable` ([UIC-MENU-5.1](MENU.md#uic-menu-51---filterable-menu)), `highlightMatches`, `emptyState`, `virtualized`, `rowHeight`, `onLoadMore` and `loadingState` to it, so a filterable dropdown marks matches, shows its own empty notice and loads further rows as a `Menu` does, and open at `placement` (`bottom start` by default). Without `selectedKeys` the dropdown holds the selection itself, starting at `defaultSelectedKeys`, so closing and reopening the menu keeps it. Its size is `menuSize`, by default the trigger size (`sm` for an `xs` trigger).

Implementation: `src/components/dropdown-menu/dropdown-menu.tsx`, `src/components/menu/menu-popover.tsx`
Verification: `src/components/dropdown-menu/dropdown-menu.test.tsx`, `e2e/dropdown-menu.spec.ts`

### UIC-DROPDOWN-MENU-1.5 - Focus return

Closing the menu by an action, Escape or a press outside shall return focus to the trigger.

Implementation: `src/components/dropdown-menu/dropdown-menu.tsx`
Verification: `src/components/dropdown-menu/dropdown-menu.test.tsx`, `e2e/dropdown-menu.spec.ts`

### UIC-DROPDOWN-MENU-1.6 - Hooks and caller attributes

The trigger shall carry the hooks below besides its button hooks, append the caller's `className`, and take `id`, `ref` and caller `data-*` attributes.

Implementation: `src/components/dropdown-menu/dropdown-menu.tsx`
Verification: `src/components/dropdown-menu/dropdown-menu.test.tsx`

### UIC-DROPDOWN-MENU-1.7 - Split button

With `onPress`, `DropdownMenu` shall draw a `role="group"` element (the root, publishing `data-split` and, while the menu is open, `data-open`) holding the action, a `Button` (`ui-dropdown-menu__action`) labelled by `label` with `icon` as its start icon that runs `onPress` and opens nothing, and the toggle, a `Button` (`ui-dropdown-menu__toggle`) showing the `chevron-down` glyph, named by the provider's `moreOptions` string, which is the menu's trigger ([UIC-DROPDOWN-MENU-1.3](#uic-dropdown-menu-13---popup-wiring)) and labels the menu unless `aria-label` or `aria-labelledby` names it. Both take `variant` (`secondary` by default), `size` and `isDisabled`. The caller's `className` and `data-*` attributes go on the group, its `id` and `ref` on the action; `iconOnly` and `showCaret` do not apply. Focus returns to the toggle when the menu closes.

Implementation: `src/components/dropdown-menu/dropdown-menu.tsx`, `src/core/strings/common.ts`, `labs/reference/dropdown-menu.css`
Verification: `src/components/dropdown-menu/dropdown-menu.test.tsx`, `e2e/dropdown-menu.spec.ts`

### UIC-DROPDOWN-MENU-1.8 - Disabled while open

`isDisabled` shall reach the menu trigger as well as the button, plain or split: a menu open when the trigger turns disabled closes through `onOpenChange(false)`, once, its items choose nothing, focus leaves it as on any close, and enabling the trigger again leaves it closed. A controlled menu is drawn closed while disabled (UIC-MENU-4.1). An `ActionRow` overflow menu is a `DropdownMenu` and follows the same rule.

Implementation: `src/components/dropdown-menu/dropdown-menu.tsx`, `src/components/menu/menu-trigger.tsx`
Verification: `src/components/dropdown-menu/dropdown-menu-locking.test.tsx`

### UIC-DROPDOWN-MENU-1.9 - Trigger name

`triggerLabel` shall name the button that opens the menu, apart from the menu, which `aria-label` or `aria-labelledby` names: a trigger that shows only its current value (a mode, a style) is announced by what it chooses, then by that value, from visually hidden text before the label, so the name still holds the visible text. On an `iconOnly` trigger it is the whole name, and on a split button it names the toggle instead of `moreOptions`.

Implementation: `src/components/dropdown-menu/dropdown-menu.tsx`
Verification: `src/components/dropdown-menu/dropdown-menu.test.tsx`, `e2e/dropdown-menu.spec.ts`

### UIC-DROPDOWN-MENU-1.10 - Hint on a disabled trigger

`tooltip` shall show on the trigger as on a `Button` ([BUTTON.md](BUTTON.md)), and `focusableWhenDisabled` keeps a disabled trigger in the tab order, `aria-disabled`, so the tooltip can say why the menu is unavailable; the menu still does not open. On a split button the tooltip is the action's, and both buttons take `focusableWhenDisabled`.

Implementation: `src/components/dropdown-menu/dropdown-menu.tsx`
Verification: `src/components/dropdown-menu/dropdown-menu.test.tsx`, `e2e/dropdown-menu.spec.ts`

## UIC-DROPDOWN-MENU-2 - Composed dropdown menu

### UIC-DROPDOWN-MENU-2.1 - Trigger and content

`DropdownMenuRoot` connects a caller-supplied `Button` to `DropdownMenuContent`. The content puts a `Menu` in an anchored popup and keeps its top-level selection through close and reopen. `DropdownMenuItem`, `DropdownMenuGroup` and `DropdownMenuSeparator` can be imported from the same entry. `DropdownMenuSub` pairs the item opening a submenu with its own `DropdownMenuContent`, using the existing submenu keyboard and placement behavior. A separately selectable group can hold its selection in the caller using `selectedKeys` and `onSelectionChange`.

Implementation: `src/components/dropdown-menu/dropdown-menu-content.tsx`, `src/components/dropdown-menu/index.ts`
Verification: `src/components/dropdown-menu/dropdown-menu-content.test.tsx`, `e2e/dropdown-menu.spec.ts`

## Hooks

| Hook                       | Kind  | Values                  | Description                                                           |
| -------------------------- | ----- | ----------------------- | --------------------------------------------------------------------- |
| `ui-dropdown-menu`         | root  | `dropdown-menu-trigger` | The trigger, also `ui-button` or `ui-button`; a split button's group. |
| `ui-dropdown-menu__caret`  | slot  |                         | The caret glyph, inside the button's end icon (also `ui-glyph`).      |
| `ui-dropdown-menu__action` | slot  |                         | A split button's action (also `ui-button`).                           |
| `ui-dropdown-menu__toggle` | slot  |                         | A split button's chevron that opens the menu (also `ui-button`).      |
| `data-open`                | state | `true`                  | The menu is open.                                                     |
| `data-split`               | state | `true`                  | The root is a split button's group.                                   |
