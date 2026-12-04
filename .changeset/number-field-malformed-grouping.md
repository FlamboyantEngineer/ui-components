---
'@flamboyantengineer/ui-components': minor
---

`NumberField`: digits grouped as no locale writes them, such as `1.5` or `12.50` in German or `1,5` in English, are refused with an error instead of read as 15 or 1250, in the plain, decimal and unit fields. New provider string `numberUnreadable`.
