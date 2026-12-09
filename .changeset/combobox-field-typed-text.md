---
'@flamboyantengineer/ui-components': minor
---

A single `ComboboxField` with `allowsCustomValue` takes typed text as its value. Its value is a `ComboboxEntry`: `{ id }` for a picked option, `{ text }` for typed text that names no option, or `null`. Typed text counts for `isRequired`, commits on Enter or on leaving the field, and is covered by dirty state, Restore and undo. Such a field owns the input's text, so it no longer takes `inputValue` or `defaultInputValue`.
