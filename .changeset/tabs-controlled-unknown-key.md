---
'@flamboyantengineer/ui-components': patch
---

`Tabs` with a controlled `selectedKey` that names no tab now reports the tabs the reader selects, and its first enabled tab takes the list's tab stop, so the host can repair the selection.

`Tabs` with `persistKey` keeps its hydrated tabs and panels when the store holds the tab already shown, nothing, or the selection is controlled; only a different stored tab mounts them again.
