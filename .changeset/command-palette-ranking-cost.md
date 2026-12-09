---
'@flamboyantengineer/ui-components': patch
---

`CommandPalette` ranks its commands again only when the commands, the page, the typed text or the filter change, splits each command's texts once, and refuses plain ASCII text that cannot hold the query before the locale-aware test: 5,000 commands rank in about 1.5 to 3 ms instead of 14 to 29 ms.
