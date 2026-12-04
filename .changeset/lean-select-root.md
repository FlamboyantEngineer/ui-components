---
'@flamboyantengineer/ui-components': patch
---

Make selects, tooltips and field labels cheaper to mount and render. `SelectField`'s list and tree-less modes build on React Aria's select behaviour without its hidden native `<select>`, which held a second copy of every option (the field already submits and validates its own value); the collection pass skips the trigger and the popover; a multiple select's chips are drawn again only when its choices change. `Tooltip` and `TruncationTooltip` render their panel the first time they open.
