---
'@flamboyantengineer/ui-components': patch
---

`NumberField`: a dot typed or pasted in a locale that writes decimals with a comma and does not group with dots (French, Norwegian, Russian) now reads as the decimal sign, so `0.25` is 0.25 instead of 25. A typed `-0` shows as `0`.
