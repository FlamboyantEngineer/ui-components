---
'@flamboyantengineer/ui-components': minor
---

`SelectField`, `Combobox` and the tree select render only the options in view by themselves once a list holds more than 100 options (or, for a select or combobox, loads its options in pages); `virtualized={false}` keeps every option in the document and `virtualized` virtualizes any list. The tree select takes `virtualized` too. A list that turned virtual stays so while the field is mounted.
