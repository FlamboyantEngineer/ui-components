---
'@flamboyantengineer/ui-components': patch
---

`PdfViewer`: a viewer that React `Activity` hides and shows again no longer takes the application down by drawing from the document that hiding destroyed. It opens the document again and returns to the reader's place, find's current match included, and an engine that throws as a page starts to draw shows that page's failure.
