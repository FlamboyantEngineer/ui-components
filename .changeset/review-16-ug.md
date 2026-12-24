---
'@flamboyantengineer/ui-components': patch
---

Controlled values: `SearchField`, `Section`, `ChatList`, `Tour`, `ListView`, `CardGrid`, `Menu`, `DropdownMenu`, `Tree`, `SegmentedChoice`, `MessageComposer`, `Board`, `DashboardGrid`, `PropertyPanel`, `EmojiPicker` and `CharacterGrid` keep the value they show when the host stops controlling it, instead of going back to the default they started with.

Collections: a list view, card grid, table, tree, tag group or menu that changes to single selection shows one selected item. Several tree rows are no longer offered a drop inside the parent they are already in.

`StepListEditor`, `FileUpload`, `DashboardGrid`: the same announcement twice in a row is read twice.

`OverflowList`, `ActionRow` and `Breadcrumb` take their folded items back when the page widens around a flex item, or any other box as wide as its content, that holds them.

Overlays: an overlay whose anchor is slotted into a shadow tree finds the scroll container there and follows its scrolling. Focus moves beside an opener that was hidden while its dialog, popover or menu was open.

Dates: `Today`, relative times and the calendar's today mark catch up within a minute after the device slept or its clock moved. A `timeZone` that does not exist, given to a component, falls back to the provider's instead of throwing.

`MediaViewer`: an item whose id is `NaN` shows. `FilterBar`, `EmojiPicker` and `Outline`: text matches `ẞ` as `ss`, and a Greek sigma wherever it stands in a word.

Reference styles: every `TreeCompare` fits the height of its container and scrolls its rows there. A tree with checkboxes or padding adds no second scroll bar to its container, so a long PDF outline has one. Printing shows an animated `SegmentedBar` that has not been scrolled to. A disabled period field is grey instead of faded, and a read-only cascader field shows the default pointer.
