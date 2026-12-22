---
'@flamboyantengineer/ui-components': minor
---

Undo and redo in a text field, a masked field, an expression field and a code field leave the caret at the text they changed instead of moving it to the end.

Holding Backspace in a `TagsInput` to clear the typed text stops at the empty input instead of going on to remove the tags.

A tag of a `TagGroup` may hold a select, a combobox, a people picker or color swatches, in place or in a popover it opens; they no longer throw.

Backspace and Delete in a text field or on a control inside a removable tag act on that control instead of removing the tag.

A delimiter typed inside a `TagsInput`'s text leaves the caret in front of the text that stays, not behind it.

`TagGroup` takes `dependencies`, values that redraw the tags of `items` when they change. The date tags of a `MultiDateField`, a blank tag of a `TagsInput` and the counts of `RelationColumns` follow a change of language or locale at once.

An exact decimal with a long run of zeros in its fraction is read in one pass instead of taking seconds.

A `NumberField` with a step below 0.000001 steps with the arrow keys, the step buttons and the wheel instead of going to 0 or staying where it is.

A percent `NumberField` reads `.5` as 0.5% instead of 0%, and a pasted `1e3` as 1,000% instead of 100,000%.

Ctrl+Z while typing in a `NumberField` takes back the typing first and leaves the finished change before it for the next press; in a `TagsInput` it is the browser's while the input holds text, so it no longer removes the tag added before.

Fields: a controlled field whose host applies `onChange` in a later render (a transition, a store that answers in a microtask) commits the value once it shows, so `onCommit` is no longer lost or called with an older value. Leaving a field commits a value once while the host is still saving it. `PinInput` keeps moving focus and completing for such a host.

`Combobox`, `ComboboxField`, `PeoplePicker`, `TimeZoneField`, the filters of `SelectField` and `Menu` and the chat history search leave the Enter that confirms a composed word to the input method in every browser, so it no longer picks an option, opens a conversation or drops the text.

Escape that cancels a composition in a search box (`SearchField`, the filters of `SelectField` and `Menu`, `CommandPalette`, `EmojiPicker`, the chat history) no longer empties the whole box.

The lists of `SelectField`, `Combobox` and `CommandPalette` choose whether to virtualize as they open and keep the choice while open, so options that arrive no longer move the reader back to the first option or drop the highlight.

A long `SelectField`, `Combobox` or `CommandPalette` list whose rows differ in height opens with the chosen option in view and shows the last one on End.

`CascaderField` renders only the options in view of a level of more than 100, and `ProblemList` draws a list of more than 100 problems in chunks near the view (`ui-problem-list__window` stands in for the rest).

`RichTextEditor` pastes a table as one line per row with tabs between the cells, keeps the caret when the host changes another part of its value, undoes a paste apart from the typing around it, and lets an Escape it did not use close the dialog around it, as `InlineTextField` now does for an unchanged text.

Inside a read-only `PropertyPanel` the plain controls (`Switch`, `Checkbox`, `SegmentedChoice`, `SearchField`, `Combobox`, `Select`, `FacetList`, `InlineEdit`, `ColorSwatchPicker` and `GridSizePicker`) now keep their value too and publish `data-readonly`; an explicit `isReadOnly={false}` keeps one usable. `Select` gains `isReadOnly`.

`CodeEditor` and `CodeBlock` keep a line of JSON over 5,000 characters plain, as every other language's, so typing in minified JSON no longer stalls.

`CodeEditor` pairs brackets and quotes typed with Option or AltGr, and its presets no longer color a keyword or digit inside a name with accented or other non-ASCII letters.

A `Form` that stays on the page no longer keeps the fields closed inside it in memory, and `form.reset()` no longer slows down with each one.

`SignaturePad` keeps the image it is reading when the host renders an equal value again.
