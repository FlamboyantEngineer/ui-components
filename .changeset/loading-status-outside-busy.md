---
'@flamboyantengineer/ui-components': patch
---

ChatList, Tree and PdfViewer keep their loading status outside any `aria-busy` element, so assistive technology announces it during the wait. ChatList and an empty pending Tree are no longer busy, and PdfViewer marks its document busy instead of its root.
