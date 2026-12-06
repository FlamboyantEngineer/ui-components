---
'@flamboyantengineer/ui-components': patch
---

Rendered buttons that spread caller props now state `type="button"` before the spread, so a caller's own `type` still wins. String splitting uses `Array.from`, a few feature checks read the global directly, and sorting passes an explicit comparer; behaviour is unchanged.
