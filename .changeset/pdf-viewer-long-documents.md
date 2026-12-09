---
'@flamboyantengineer/ui-components': minor
---

`PdfViewer` stays responsive in long documents. Pages and thumbnails render again only when a change reaches them, the pixel ratio is read once, find searches a deferred query so typing never waits for the whole document, only the pages near the view group their match ranges, and `renderSearch`'s `results` are built only while `renderSearch` is set. The engine's page type gains an optional `cleanup()`, which the viewer calls when a page or thumbnail leaves the view and after each printed page, so the engine releases parsed pages and decoded images. A zoom request the caller declined is reported again when the reader repeats it.
