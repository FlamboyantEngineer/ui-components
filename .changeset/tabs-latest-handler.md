---
'@flamboyantengineer/ui-components': patch
---

Report a tab selection to the `onSelectionChange` of the latest render: after a host render for which the tabs drew nothing again, a selection still called the handler of an earlier render, with that render's values. Show a rich text editor or rich composer again after an `Activity` hid it without throwing.
