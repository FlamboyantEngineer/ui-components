---
'@flamboyantengineer/ui-components': minor
---

TransferList: a key typed in one side's filter, or a selection there, no longer rebuilds the other side (5,000 items: 38 to 48 ms down to 7 ms a key). The root publishes `data-reordering` instead of `data-reorderable`, the word every other reordering collection uses.
