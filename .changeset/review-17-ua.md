---
'@flamboyantengineer/ui-components': patch
---

Overlays, drags and fields work where the library is drawn in a frame, a popup window or a shadow root. The keys of a command palette, a searched select or a filterable menu reach the highlighted entry, overlays open beside their buttons, an open dialog blocks the page of its own window, a keyboard drag follows the keys of its window, dialogs and sections have their names and controls their descriptions, and a slider's press ends with its release. Keyboard focus shows its ring there, and an overlay that waited for content has the focus back.

`PortalContainerProvider` keeps what is below it when its container is given or taken later.

Virtualized collections (`ListView`, `Tree`, `Table`, `Board`, `CardGrid`, `EmojiPicker` and the lists of pickers and menus) keep focus on its row when rows arrive above it, and keep their rows, with the text, menus and pictures they hold, while a tab panel or pane hides them. `PdfViewer` keeps its drawn pages then too.

`Toast` swipes away with a finger that starts on its text.

`NumberField` and the date fields read the digits of the reader's script under a locale that names its own digits, and those of a number pad under one with native digits. The message that lists a number field's units, the range presets of `RelativeDateField` and the references of a chart's summary are worded in the language of the message, with the new `MessageQuantity` for a message that takes an amount and a unit.

`MultiDateField` shows its chosen days while it is disabled, and the calendars of the date fields mark today only once the reader's clock is known, so a server's page hydrates unchanged.

`PivotTable` and `pivot` group dates by their day in the provider's time zone; `pivot` takes a `PivotLocale` with it. Time axes, timelines and chart points name the zone of an hour that occurs twice as the clocks go back, and a low chart's value axis ends on its ticks.

Arrow keys held with Alt, Control or Command are left to the browser in toolbars, toggle groups, outlines, trees of categories, diagrams, tags and PIN cells, and `ConditionBuilder` moves a rule with Alt alone. `PinInput` takes a whole code pasted in any cell and keeps a selected code after Caps Lock. `CodeEditor` lets Tab leave after Escape though Caps Lock was pressed between, and follows its caret inside a shadow root.

Searches of text whose marks carry vowels or change a letter, as in Hindi or Thai, match the words typed and no others. Relative times and labels no longer start with a capital in Georgian.

A table's CSV export guards cells that start with a line feed or a full-width sign, and reads long runs of digits in one pass, as pasted cells and number filters do.

`InlineEdit` marks a disabled value at rest and shows its pencil on a screen without hover. A select's reserved width follows its font. Copy feedback, a scroll region's scrollbar and the tips of fields and code no longer stay when an `Activity` hides them before their timer ends.

`CardGrid`, `Timeline`, `DashboardGrid`, `NavigationRail`, `DockPanel` and the charts read a size that is not finite or not above 0 as their default instead of throwing or drawing nothing.
