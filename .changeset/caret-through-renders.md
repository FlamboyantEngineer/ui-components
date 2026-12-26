---
'@flamboyantengineer/ui-components': patch
---

Keep a caret move in the rich text editor and the rich composer when a render commits before the browser reports the move: an arrow key pressed just before the host rendered could leave the caret where it was.
