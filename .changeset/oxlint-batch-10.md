---
'@flamboyantengineer/ui-components': patch
---

Move helpers that capture nothing out of the functions that declared them, so each render no longer recreates them.
