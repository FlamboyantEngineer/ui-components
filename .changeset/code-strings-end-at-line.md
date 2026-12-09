---
'@flamboyantengineer/ui-components': patch
---

Code presets end a quoted string at its line's end when it is not closed, so an apostrophe (`it's`) or a half-typed string no longer colours the lines below it; HTML colours no quotes in text. The editor therefore never tokenizes a preset source whole again after a typing pause (a 2 MB file froze for 0.3 to 0.5 s after each pause); custom syntax is still checked, in 64 KB slices between frames.
