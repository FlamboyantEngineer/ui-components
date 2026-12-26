---
'@flamboyantengineer/ui-components': minor
---

Visual faults of the second review round.

**Table**: a virtualized table with measured rows and column groups follows its container's width.

**Code Editor**: the gutter publishes the measured property `--ui-code-editor-line-digits`, the number of digits of the last line number, so a stylesheet can make room for them.

**Cascader Field**: the trigger ends with a chevron, in the new `ui-cascader-field__chevron` slot.

**Diagram Canvas**: fitting keeps every node clear of the minimap, unless the minimap takes half the view's height or more.

**Inline Text Field**: a read-only or disabled field no longer shows its placeholder.

**Timeline**: a milestone's label that would be cut off at the end of the range publishes `data-side="start"` and is drawn before the diamond.
