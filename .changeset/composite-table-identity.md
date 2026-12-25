---
'@flamboyantengineer/ui-components': patch
---

`PivotTable` and the `Timeline` table view hand `Table` the same columns and rows across renders that do not change them, so expansion and selection changes keep the table's memoised layout and cell grid.
