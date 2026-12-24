---
'@flamboyantengineer/ui-components': patch
---

`NumberField` with `units` reads every minus the exact decimal field reads: besides the hyphen and the minus sign, an en dash, a figure dash and the small and full-width hyphens, typed or pasted as the sign, make the number negative, so `–5 cm` with an en dash is minus five centimetres instead of an error. A dash that is no sign, as in `5–7`, stays unreadable.
