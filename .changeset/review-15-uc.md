---
'@flamboyantengineer/ui-components': patch
---

Undo and redo in a text field, a masked field, an expression field and a code field leave the caret at the text they changed instead of moving it to the end.

Holding Backspace in a `TagsInput` to clear the typed text stops at the empty input instead of going on to remove the tags.
