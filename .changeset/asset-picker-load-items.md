---
'@flamboyantengineer/ui-components': minor
---

`AssetPicker` takes its loader as `loadItems` (an `AssetPickerLoader`), as the other pickers do; `search` and `AssetPickerSearch` are gone. A search whose results no longer list the chosen asset drops the choice, so Insert never places an asset the reader cannot see.
