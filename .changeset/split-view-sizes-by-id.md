---
'@flamboyantengineer/ui-components': minor
---

`SplitView` has one size API: `size`, `defaultSize`, `onSizeChange` and `onSizeChangeEnd` are removed (use `sizes`, `defaultSizes`, `onSizesChange`, `onSizesChangeEnd`), and `separatorSize` is renamed `size`. Panes are addressed by ID: `onCollapse(id)`, `onExpand(id)`, `handle.collapse(id)` and `handle.expand(id)`. A drag abandoned without an end now calls the new `onSizesChangeCancel`, returns an uncontrolled split to its sizes before the drag and pairs any collapse it reported with `onExpand`.
