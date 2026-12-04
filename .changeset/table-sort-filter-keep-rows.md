---
'@flamboyantengineer/ui-components': patch
---

`Table` keeps a row's node through a sort or filter when its children are unchanged, indexes rows for reordering only while it reorders, and draws plain text cells without the control cell wrapper, so a sort or a search key in a large table draws less again.
