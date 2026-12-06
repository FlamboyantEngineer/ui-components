---
'@flamboyantengineer/ui-components': minor
---

Rows that collapse into a "more" menu share one vocabulary. `ActionRow` takes `role="toolbar"` (or `none`, the default) in place of the `toolbar` boolean, and its `overflow` is `none` (the default, was `visible`) or `menu`; `data-overflow` follows. `ActionRowAction` takes `priority`: with `overflow="menu"`, actions with a higher priority stay longest. `ToolbarRowItem` runs a required `onPress` when chosen from the overflow menu, in place of the optional `onAction`, so a collapsed tool always acts. `OverflowList` passes `getPriority` and `minVisible` to its measurement and hands `renderItem` each item's own position when the kept items are not one run.

One range of numbers: `./core` exports `NumberBounds` (`{ min?, max? }`, either bound open), which a `Table` number column filter and a `FilterBar` `between` condition both take; `TableNumberRange` and `FilterNumberRange` are gone. A `FilterBar` range with one bound is complete, keeps the values on its side and reads `is at least 2` or `is at most 5`. `Table` and `Tree` filters now ignore accents as every other collection filter does (`cafe` finds `Café`), and a tree's marks follow.
