---
'@flamboyantengineer/ui-components': minor
---

Overlays and navigation, review 5.

- `Sheet` and `Drawer` take one edge prop, `side`, with the values `top`, `bottom`, `left`, `right`, `start` and `end` (type `OverlayEdge`), defaulting to `end` for both, so a default sheet mirrors in right-to-left text. Both publish the resolved physical edge in `data-side`. `Drawer`'s `position` and the `DrawerPosition` and `SheetSide` types are removed.
- Dismissal props are named by what they refuse, on `Dialog`, `AlertDialog`, `AlertDialogConfirmation`, `Sheet`, `Drawer` and `Popover`: `isOutsideDismissDisabled` replaces `isDismissable` (with the opposite sense; an alert dialog still refuses outside presses by default) and `isEscapeDismissDisabled` replaces `isKeyboardDismissDisabled`.
- `TabsList`'s `onRemove` receives the key of the tab to remove instead of a set holding it.
- A modal drawn by a `DialogController` entry's `render` plays its exit: `render` receives `onExitComplete` and an `isOpen` that turns false while the modal leaves, and the host keeps it mounted until `onExitComplete` is called. `confirm`, `alert` and `prompt` now play their exits.
- `DialogHost` mounts one new modal per commit also when modals close and as many open in the same tick, so only the topmost is reachable.
- Toast timers pause while the region's page is hidden, keep running for a region when a list of the same queue unmounts, and a dismissed toast whose `id` is reused during its exit still calls its `onClose`.
- `Announcer` reads every announcement made in one tick: each message is its own `ui-announcer__message` element in its region.
- A `NavigationMenu` panel opened by hover is pinned once focus moves into it.
- `FloatingToolbar` forgets focus it held when it closed with focus inside.
- Overlays following an anchor (`autoUpdateOverlay`) also follow scrolls inside shadow roots around the anchor.
