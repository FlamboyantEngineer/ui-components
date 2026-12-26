---
'@flamboyantengineer/ui-components': minor
---

Opening a context menu by a long touch, or by Control and a press on macOS, ends the press that asked for it. Sliding the finger under the open menu no longer moves a calendar event or a timeline bar.

An image `Attachment` shows keyboard focus on its picture, Download and Remove in the reference stylesheet.

Screen readers hear a loading `Table` or `Outline`, a pending `Banner` and its updates, and a tool call's decision again: none of them stands inside an element marked `aria-busy`. A running tool call marks its panel busy instead of its card. Inside a chat transcript the status line ("Thinking…"), a plan's steps and an approval's decision are announced by the transcript's own live region, since a streaming message is busy.

A `Timeline` whose table view cannot be downloaded shows an error with Retry in its place, instead of taking the page around it down.

Escape pressed to drop an input method's candidate no longer closes an annotation's open card, a field's message or its help.

`CodeEditor` completion reads the whole word before the caret in any alphabet, so names with accents or in Cyrillic complete, and a diagnostic underlines the whole word at its column.

Enter between two brackets of a `CodeEditor` that hold only spaces moves the closing bracket to its line's indentation, without the spaces before it.

A submenu that finds no room on either side of a narrow window shifts over its parent menu by the least it needs, instead of being cut off.

In forced colors the reference stylesheet writes the current page of a navigation rail and a navigation menu in the system's selection text color.

A signature given as an image keeps white paper behind it in the dark theme, and dims while the pad is disabled, in the reference stylesheet.

The selection boxes of a table have the corners of a checkbox in the shadcn stylesheet, instead of looking like radio buttons.

`CodeEditor`, the rich message composer and `SignaturePad` announce the same words again when they come twice in a row, such as F8 reaching a second problem with the same message.

A `Table` row's name no longer repeats the names of its own controls: "East", not "Expand Expand East".

A `Table` with an edit history reports no unhandled rejection for a promise of `onCellsChange` that the host handles itself.

A group of a `NavigationRail` that the reader closed stays closed when `Activity` hides and shows the rail.

Holding Enter on a `SplitView` handle or a table's column resizer, and holding the key on a tag or a matrix cell, acts once instead of flipping it back and forth.

A menu section with `selectionMode="single"` shows one item at most as chosen, as a whole menu does.

A `Timeline` item's description names only the keys that `canChangeItem` allows. The provider string `timelineKeyboardHint` now takes `'move'`, `'resize'` or `'both'` instead of the kind of item.

A `NavigationMenu` opens on hover again after its open item was removed.

`TableHandle` reveal no longer answers `filtered` for a child of a pinned row while nothing filters.

A `SplitView` pane with a `collapsedSize` is never drawn narrower than that rail.

The set filter of a `Table` column of dates lists each day once, as the cells write it and in date order.

A `ContextMenu` mounts its menu when it first opens, so a tree or a list with a menu on every row draws and moves faster.

`CodeEditor` draws the lines, colors and line numbers that come into view as soon as the editor grows, not only after it is scrolled.

A disabled `CodeEditor`, expression field or math field fades its colored source in the reference stylesheet.

The second line of a menu item or a command starts exactly under its label in the reference and shadcn stylesheets, at every size.

A virtualized `Table` with content-sized columns measures only the rows that scroll in or change, not every drawn row on each frame.

In the reference stylesheet a `Table`'s summary, group, aggregate, detail and action cells and the notes of a sequence in `StateMachineSequence` show keyboard focus, and the name of a column group of a virtualized table stands in the middle of its cell.

Below a width of 30rem a `StepListEditor` stacks the boxes of each step, and a `TreeCompare` fits a 320 pixel page, in the reference stylesheet.

Avatars, calendar days, tags, chips and other boxes with text in the reference and shadcn stylesheets grow with the reader's font size.

A table's covered edges, a state machine's sequence, a zoomed image or PDF, the block handle of a `RichTextEditor`, overlay scrollbars and the time columns stay in place under an ancestor scale or zoom.

A swipe up or down that starts on an editable `Timeline` bar scrolls the page. In the reference stylesheet a timeline no longer holds a vertical swipe that its own rows cannot take.
