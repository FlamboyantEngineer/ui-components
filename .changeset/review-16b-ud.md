---
'@flamboyantengineer/ui-components': minor
---

`ToolbarRow`, `ActionRow`, `DockPanel` launchers and the message commands of `Chat`: a press acts on the control under the pointer, whichever one had focus before, also for a control partly under the edge fade of a scrolling toolbar. Tab still returns to the control the reader last used, and a field that uses Tab itself keeps its place.

`OverflowList`, `Tabs`, `ActionRow` and `Breadcrumb` keep the items in their "more" menu unmounted while the row resizes or its selection changes.

`Button` sets up its tooltip only once it has a hint, so buttons without one mount and update with less work.

`Menu`, `DropdownMenu` and `ContextMenu` draw only the rows in view once `items` holds more than 100 entries, and rows measure themselves, so descriptions and section headings fit. `virtualized` turns this on or off. The `rowHeight` prop is removed.

`Portal` no longer takes `preserveTabOrder`.

`Badge` with `variant="status"` takes `isPending` and a presence `status`. `StatusLight` is removed.

`Empty`, `EmptyHeader`, `EmptyMedia`, `EmptyContent` and `EmptySize` are removed; `EmptyState` is the one empty notice.

`resolveResizeKeyboardValue` and `ResizeKeyboardInput` are no longer exported.

`ToastList` and `ToastListProps` are removed; `ToastRegion` draws the toasts.

`DropdownMenu` and `ContextMenu` export no second names for the parts of `Menu`, and `DropdownMenuContent` is removed.

Every button-like control in a dialog passes Control+Enter to its own `onKeyDown`.

`Menubar` opens the neighboring menu at once instead of a frame later.

`openMenu` of the testing helpers returns the open menu when a host keeps closed ones mounted.

The reference stylesheet rests spinners and the chat's shimmering labels while they are scrolled out of view.
