---
'@flamboyantengineer/ui-components': patch
---

`Tabs` reports through `onSelectionChange` only the selections the reader makes: no longer the first tab picked on mount, a press on the tab already selected, the first tab picked for a moment when the selected tab closes (only its neighbour is reported, once), or a fallback for a controlled key that names no tab. Closing the last tab moves focus to the add button, else to the list, instead of dropping it.
