---
'@flamboyantengineer/ui-components': patch
---

`TimeZoneField` keeps the strings it describes zones with instead of two date formats per zone and locale for the life of the page (about 36 MB for the platform's zones), and no longer describes zones while the browser is idle after a field mounts: it describes them when the pointer or focus reaches the trigger. A field that starts from `committedValue` shows that zone with spaces for underscores before its list opens.
