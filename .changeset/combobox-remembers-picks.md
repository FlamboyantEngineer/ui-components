---
'@flamboyantengineer/ui-components': patch
---

A combobox remembers the options it picked itself: after a later search that does not list the chosen option, leaving the field shows its label again instead of an empty input that still submits the old value. `knownOptions` is now needed only for values that arrive from outside.
