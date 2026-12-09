---
'@flamboyantengineer/ui-components': patch
---

Table, Tree and ListView crossing the automatic virtualization threshold no longer take focus back from a reader who pressed elsewhere, refocus without scrolling the page and stop waiting for an undrawn row after a few frames. Restoring the scroll offset ends after a few frames, when the content stops growing, or on any other scroll, so an offset the shorter content cannot reach no longer pins the view. A TransferList side that virtualizes by itself measures its rows as a ListView does, so its rows keep their height past 100 items.
