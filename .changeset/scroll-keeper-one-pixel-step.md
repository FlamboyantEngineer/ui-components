---
'@flamboyantengineer/ui-components': patch
---

`MessageScroller` and the chat transcript no longer take a reader's one-pixel first step away from the end for the browser clamping a shrunken scroll range, which pulled the view back to the end and could stop keyboard scrolling short of the top. A clamp now needs the scroll range to end above the held position.
