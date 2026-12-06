---
'@flamboyantengineer/ui-components': minor
---

`Table` keeps resized widths in the column layout: `TableColumnLayout` gains `widths`, so `columnLayout`, `defaultColumnLayout` and `onColumnLayoutChange` cover them, and `persistKey` stores one record (order, hidden columns, widths) under the key itself instead of two. `onColumnWidthsChange` is removed; a resize reports the widths the reader set once through `onColumnLayoutChange`.
