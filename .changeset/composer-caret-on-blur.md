---
'@flamboyantengineer/ui-components': patch
---

Rich editors and the rich composer take the browser's caret into their state when they lose focus, so an insertion from outside lands where the reader left the caret even when the last caret move's selection change arrived after focus left.
