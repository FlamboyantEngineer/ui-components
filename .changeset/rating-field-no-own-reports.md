---
'@flamboyantengineer/ui-components': patch
---

A controlled `RatingField` given a value off its picks (`2.3`) no longer calls `onChange` on mount and after every render; it reads the value as its pick (`2`) and reports only the reader's picks.
