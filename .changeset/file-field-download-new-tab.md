---
'@flamboyantengineer/ui-components': patch
---

`FileField`'s download links open in a new tab, so a file on another origin, which the browser will not download by name, no longer navigates the whole page away. A file on the page's own origin still downloads.
