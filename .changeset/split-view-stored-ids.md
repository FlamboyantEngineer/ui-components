---
'@flamboyantengineer/ui-components': minor
---

`SplitView` stores its sizes beside the pane IDs (`{ ids, sizes }`) and reads them by ID, so a pane keeps its own size when the host shows the panes in another order next time; sizes stored in the earlier shape fall back to the defaults. A press on a separator that never moved no longer calls `onSizesChangeCancel`.
