# Context Menu

A context menu lists actions for whatever the reader points at. `ContextMenu` shows a menu that something outside React opens, moves and closes through a `MenuController` (from `createMenuController` or `useMenuController`), anchored to a viewport point or an element; a host keeps its own menu state and drives the controller. `ContextMenuTrigger` composes a `ContextMenu` with any element: it opens at the pointer on a secondary click or a long touch, and at the element's bottom start corner on the Context Menu key or Shift+F10. Both draw the menu family's hooks ([MENU.md](MENU.md)) and put their popover on the `context-menu` overlay layer by default; they add no hooks of their own.

## UIC-CONTEXT-MENU-1 - Context menu trigger

### UIC-CONTEXT-MENU-1.1 - Opening at the pointer

A secondary click on the target (a `contextmenu` event) shall prevent the browser's own menu, keep the event from reaching enclosing context menu triggers, and open the menu at the pointer ([UIC-CONTEXT-MENU-1.9](#uic-context-menu-19---placement-that-fits)), except on a text control inside the target (a text input, a text area or editable content, not the target itself), where the browser's own menu edits the text, unless `opensInsideText` asks for the menu there too. The menu is a popover anchored to that point, so it publishes `data-placement`.

Implementation: `src/components/context-menu/context-menu.tsx`, `src/components/context-menu/context-menu-target.ts`, `src/components/context-menu/menu-anchor.ts`
Verification: `src/components/context-menu/context-menu-target.test.tsx`, `e2e/context-menu.spec.ts`

### UIC-CONTEXT-MENU-1.2 - Opening from the keyboard

The Context Menu key or Shift+F10 pressed on the focused target shall open the menu at the target's bottom start corner, `DEFAULT_DROPDOWN_OFFSET` (4 pixels) below it, placed as at a point ([UIC-CONTEXT-MENU-1.9](#uic-context-menu-19---placement-that-fits)), unless `placement` places it against the target instead. Pressed in a text control inside the target (a text input, a text area or editable content, not the target itself), the keys stay with the control and its editing menu, as a secondary click does, unless `opensInsideText` asks for the menu there too, for a menu about that control, such as a field's. A control inside the target that stops the key before it bubbles, as React Aria controls such as a select trigger do, still opens the menu of the innermost target the key reached, once every handler has run, unless a handler prevented the key's default.

Implementation: `src/components/context-menu/context-menu-target.ts`, `src/components/context-menu/menu-anchor.ts`
Verification: `src/components/context-menu/context-menu-target.test.tsx`, `src/components/context-menu/context-menu-text.test.tsx`, `e2e/context-menu.spec.ts`

### UIC-CONTEXT-MENU-1.3 - Long press

A touch that rests on the target for 500 milliseconds without moving more than 10 pixels shall open the menu at the touch point, also when it rests on a pressable (a `Button`, a list or table row, a tab, a menu item) or a gesture surface inside the target that stops the press on its way out: the target watches the touch on its way in and decides when the delay ends, after every handler ran. A touch on a text control inside the target leaves the platform's own text handling alone, unless `opensInsideText` asks for the menu there too, and an element inside that prevented the touch's default, or a nested target, keeps it ([UIC-CONTEXT-MENU-1.7](#uic-context-menu-17---requests-handled-elsewhere)). Disabling or unmounting the trigger cancels a pending touch; re-enabling does not resume it. A `contextmenu` event the platform sends for the same press is ignored, so the menu opens once. Opening ends the press that asked for it, a touch or a primary mouse press with Control (a secondary click on macOS), as cancelled, with any drag it began: sliding or lifting the pointer under the open menu moves, resizes and presses nothing.

Implementation: `src/components/context-menu/context-menu-target.ts`
Verification: `src/components/context-menu/context-menu-target.test.tsx`, `e2e/context-menu.spec.ts`

### UIC-CONTEXT-MENU-1.4 - Focus

Opening shall move focus to the first enabled item. A focusable target takes focus as the menu opens, so closing the menu by an action, Escape or a press outside returns focus to it; otherwise focus returns to where it was before the menu opened.

Implementation: `src/components/context-menu/context-menu-target.ts`, `src/components/context-menu/context-menu.tsx`
Verification: `src/components/context-menu/context-menu-target.test.tsx`, `e2e/context-menu.spec.ts`

### UIC-CONTEXT-MENU-1.5 - Dismissal

The open menu shall close on Escape, on a primary press outside it and on a secondary press outside it (where the browser then shows its own menu), without running an action. A secondary click inside the menu does not open the browser's menu. With `isDisabled` the target keeps the browser's menu and opens none: the trigger mounts no menu, and disabling it closes an open one.

Implementation: `src/components/context-menu/context-menu.tsx`, `src/components/context-menu/menu-state.ts`
Verification: `src/components/context-menu/context-menu-target.test.tsx`, `e2e/context-menu.spec.ts`

### UIC-CONTEXT-MENU-1.6 - Target and menu

`ContextMenuTrigger`'s first child shall be the target element, which receives the trigger's event handlers and a ref; its own handlers and ref keep working (merged as UIC-COMPOSITION-2.2 describes, so a React 19 callback ref's cleanup runs on detach), and it keeps its own role and name. The remaining children (a `Menu`) are the menu. The menu and its popover (a React Aria dialog that, like a platform context menu, holds the page still while open) are named by `aria-label`, by default the provider string `contextMenu`, unless the `Menu` has its own `aria-label`; the popover takes `className`, `id` and caller `data-*` attributes and sits on the `context-menu` layer.

Implementation: `src/components/context-menu/context-menu.tsx`, `src/components/context-menu/context-menu-target.ts`, `src/core/strings.ts`
Verification: `src/components/context-menu/context-menu-target.test.tsx`, `src/components/context-menu/context-menu.test.tsx`

### UIC-CONTEXT-MENU-1.7 - Requests handled elsewhere

A secondary click, long touch or key whose default the target's own handler, or a handler on an element inside the target, prevented shall open no menu: a cancelled touch opens nothing when its delay ends and leaves the browser's later events alone, and a cancelled secondary click also drops a pending long press. Each of the target's own handlers runs once per event. A long touch on nested targets opens only the innermost target's menu, as a secondary click does. A target built with `useContextMenuTarget` and an `accepts` test opens nothing for a request whose event target that test refuses, such as one on a tile inside a grid whose menu is only for its empty space, and leaves that request's default alone, so the browser's menu or an outer target's still opens.

Implementation: `src/components/context-menu/context-menu-target.ts`
Verification: `src/components/context-menu/context-menu-cancel.test.tsx`, `src/components/dashboard-grid/dashboard-grid-menu.test.tsx`, `e2e/context-menu.spec.ts`

### UIC-CONTEXT-MENU-1.8 - Non-modal menus

`ContextMenu` and `ContextMenuTrigger` shall accept `isNonModal`, false by default. The default menu blocks outside content and page scrolling while open. A non-modal menu leaves outside content reachable, visible to assistive technology and selectable, preserving an existing text selection when it opens. Focus still enters the first enabled item; actions, Escape and outside primary or secondary presses still close it, and portalled submenus share its non-modal behavior and outside-press boundary.

An outside primary press on a non-modal menu also reaches the outside control. Scrolling an element containing its trigger, including the trigger itself, closes the menu; scrolling the page keeps it open. A point anchor stays at its viewport coordinates until the controller moves it; an element anchor follows its element.

Implementation: `src/components/context-menu/context-menu.tsx`, `src/components/menu/menu-popover.tsx`
Verification: `src/components/context-menu/context-menu.test.tsx`, `e2e/context-menu.spec.ts`

### UIC-CONTEXT-MENU-1.9 - Placement that fits

A menu at a point shall open as platform menus do: after the point (to its right, or its left right to left), `DEFAULT_POINT_OFFSET` (2 pixels) away, with its top edge on the point (`end top`, so it publishes `data-placement` `right` or `left`). A menu taller than the room below the point shall slide up along the point's side until it fits inside the viewport less `DEFAULT_OVERLAY_GUTTER` (8 pixels), and is never cut while it fits the viewport; only a menu taller than the viewport is capped to it and scrolls. A menu wider than the room after the point opens before it. A secondary press further along the same line can land on such a menu, which covers the rest of the pressed line; `pointPlacement` (a `Placement`) places a menu at a point another way, such as `bottom start`, below the point, which keeps that line in view. A keyboard opening without `placement` is placed the same way from the target's bottom start corner. Submenus, `MenuTrigger` and `DropdownMenu` keep their own placement ([UIC-MENU-4.3](MENU.md#uic-menu-43---popover)). In the reference and shadcn/ui stylesheets a menu popover that scrolls fades each edge its items run past.

Implementation: `src/components/context-menu/menu-anchor.ts`, `labs/reference/menu.css`, `labs/shadcn/menu.css`
Verification: `src/components/context-menu/context-menu-target.test.tsx`, `src/components/context-menu/context-menu.test.tsx`, `e2e/context-menu.spec.ts`

## UIC-CONTEXT-MENU-2 - Menu controller

### UIC-CONTEXT-MENU-2.1 - Controller

`createMenuController()` shall return a controller with `open(anchor, { items })`, where the anchor is a viewport point `{ x, y }` or an element, `move(anchor)`, `setItems(items)`, `close()`, `isOpen()`, `getSnapshot()` and `subscribe(listener)`. The snapshot (`isOpen`, `anchor`, `items`) is immutable and replaced on every change; listeners run after each change and only then. Opening an open menu moves it; moving or closing a closed menu changes nothing. `useMenuController()` returns a controller that lives as long as the calling component, and `useMenuControllerState(controller)` subscribes a component to its snapshot.

Implementation: `src/components/context-menu/menu-controller.ts`
Verification: `src/components/context-menu/menu-controller.test.ts`

### UIC-CONTEXT-MENU-2.2 - Controlled menu

`ContextMenu` shall show its children (a `Menu`), or a `Menu` of the controller's entries, while its controller is open: at a point anchor, or at an element anchor's bottom start corner, as [UIC-CONTEXT-MENU-1.9](#uic-context-menu-19---placement-that-fits) places them, or against an element anchor with `placement` (a `Placement`) when one is given. Focus enters the first item, and an action, Escape or a press outside closes the controller, so subscribers see the menu close. The menu mounts when it first opens and stays mounted, so a closed menu on every row of a long list costs next to nothing.

Implementation: `src/components/context-menu/context-menu.tsx`, `src/components/context-menu/menu-state.ts`
Verification: `src/components/context-menu/context-menu.test.tsx`, `e2e/context-menu.spec.ts`

### UIC-CONTEXT-MENU-2.3 - Moving an open menu

`move(anchor)` shall reposition the open menu at the new anchor without remounting it: its items, focus and submenus stay as they are.

Implementation: `src/components/context-menu/menu-anchor.ts`
Verification: `src/components/context-menu/context-menu.test.tsx`, `e2e/context-menu.spec.ts`

### UIC-CONTEXT-MENU-2.4 - Layers

A `ContextMenu` shall sit on `layer` (`context-menu` by default), so it stacks above `dropdown` menus and below `tooltip` and `toast` content ([PORTAL.md](PORTAL.md)).

Implementation: `src/components/context-menu/context-menu.tsx`, `src/components/menu/menu-popover.tsx`
Verification: `src/components/context-menu/context-menu.test.tsx`, `e2e/context-menu.spec.ts`

## UIC-CONTEXT-MENU-3 - Composed menu parts

### UIC-CONTEXT-MENU-3.1 - Content and submenus

`ContextMenu` and `ContextMenuTrigger` shall take a [Menu](MENU.md) composed of its own parts: `MenuItem`, `MenuSection`, `MenuSeparator` and a `SubmenuTrigger`, which pairs an item with the `MenuPopover` holding its nested `Menu`. Submenus keep the menu's action routing, selection roles, keyboard access and focus restoration.

Implementation: `src/components/context-menu/context-menu.tsx`
Verification: `src/components/context-menu/context-menu-parts.test.tsx`

### UIC-CONTEXT-MENU-3.2 - Part names

The parts of a context menu's menus, submenus included, shall carry `context-menu-*` names (`context-menu-content`, `context-menu-item`, `context-menu-shortcut`, `context-menu-group`, `context-menu-label`, `context-menu-separator`) instead of `dropdown-menu-*` (UIC-MENU-4.7).

Implementation: `src/components/context-menu/context-menu.tsx`
Verification: `src/components/menu/menu-slot-names.test.tsx`
