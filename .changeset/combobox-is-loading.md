---
'@flamboyantengineer/ui-components': minor
---

`Combobox` and `ComboboxField` take `isLoading` (root `data-loading`) for suggestions that are still being fetched, in place of `isPending`. On `ComboboxField`, `isPending` is only the field's own state (a check of its value is running) and no longer draws the list's busy indicator.
