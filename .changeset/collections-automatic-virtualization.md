---
'@flamboyantengineer/ui-components': minor
---

`ListView`, `TransferList`, `Board` and `RelationMatrix` virtualize by themselves above 100 items, like `Table` and `Tree`: `virtualized` is unset by default, and `true` or `false` forces it. A `ListView` counts its `items` (not with sticky headers) and measures its rows unless `rowHeight` is set; `TransferList` decides per side and `Board` per cell; `RelationMatrix` turns on while either axis has more than 100 entries. A board move now hands new item lists only to the cells it changes.
