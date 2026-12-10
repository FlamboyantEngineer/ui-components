---
'@flamboyantengineer/ui-components': patch
---

The `Dialog` a `DialogHost` render entry draws is open only while the entry is, and otherwise as its own `isOpen` says: an open entry's dialog can close itself, and with `keepMounted` stays mounted, hidden and inert while the entry stays listed.
