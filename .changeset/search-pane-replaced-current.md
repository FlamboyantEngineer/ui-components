---
'@flamboyantengineer/ui-components': patch
---

SearchPane keeps a current result after Replace when it holds the current result itself: once the host removes the replaced result, the one now at its place becomes current and is reported, so Replace stays enabled and keeps focus.
