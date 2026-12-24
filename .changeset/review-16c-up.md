---
'@flamboyantengineer/ui-components': patch
---

`NumberField` reads a dash as the minus in every variant. The plain field, with step buttons, presets, a percent, currency or unit format, and the inputs of a range or slider now take the minus sign, the figure dash, the en dash and the small and full-width hyphens where they take a hyphen: `–5` typed or pasted with an en dash is minus five, where the dash was dropped and the field kept 5. A full-width minus from an input method reads the same once its composition ends, and so does a dot the locale writes as a comma. A field without negative numbers still refuses the dash, and so does a range such as `5–7`. A nondecimal field (`radix`) reads the same characters.
