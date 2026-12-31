---
'@flamboyantengineer/ui-components': patch
---

`RichTextEditor` and the rich `MessageComposer` keep a key pressed just after they take focus: ProseMirror's check of the selection twenty milliseconds after focus no longer draws the old caret over an arrow or a selecting chord the browser has not reported yet.
