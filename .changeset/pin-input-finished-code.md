---
'@flamboyantengineer/ui-components': patch
---

`PinInput` calls `onComplete` only when the code is finished: the last empty cell is filled, a whole code is pasted or autofilled, or Enter is pressed on a full code. Overwriting a cell of a full code commits it without completing it. Ctrl+A (Cmd+A) selects every cell (`data-selected`), and Backspace or Delete then empties them all.
