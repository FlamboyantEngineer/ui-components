---
'@flamboyantengineer/ui-components': patch
---

`NumberField` no longer rounds and commits a value when a reader only tabs through it or presses Enter without editing: unedited text stands for the value in the plain, range and unit inputs. The field now shows every fraction digit its value has (`1.23456`, not `1.235`) unless `formatOptions` limits the digits (`maximumFractionDigits`, significant digits, a rounding increment or compact notation).
