---
'@flamboyantengineer/ui-components': patch
---

`DockPanel` reads panes inside fragments and warns in development about other children; a standalone `DockPanelPane` attaches its `ref`. A toggle action in an `ActionRow` overflow menu stays a checked menu item. A count `Badge` with a count that is not finite renders nothing. A `ProjectionOutlet` under a provider draws nothing on the server and during hydration, so its fallback never flashes in place of projected content.
