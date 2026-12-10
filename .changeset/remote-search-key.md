---
'@flamboyantengineer/ui-components': minor
---

`SelectField`, `Combobox`, `ComboboxField`, `PeoplePicker` and `AssetPicker` take `searchKey`, which names what `loadItems` searches: a new key searches the current query again from its first page. `loadItems` may be a new function on every render, such as one written inline that updates the host's state: the latest one runs, and a new function alone starts no search and keeps the results and their paging.
