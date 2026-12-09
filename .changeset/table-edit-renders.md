---
'@flamboyantengineer/ui-components': patch
---

Table: opening or closing a cell editor renders only the cell that opens and the one that closes. Each cell reads the edited cell from a store, so the row model keeps its identity and React Aria keeps every other row; on 3,000 rows opening went from 572 to 213 ms.
