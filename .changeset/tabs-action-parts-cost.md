---
'@flamboyantengineer/ui-components': patch
---

`TabsList` with `renderAfterTab` keeps one observer for its owned tab ids and one for its bar instead of making new ones on every commit, and a parent render (including one with an inline `renderAfterTab`) no longer measures every part again unless the actions changed.
