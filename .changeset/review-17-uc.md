---
'@flamboyantengineer/ui-components': minor
---

`MiniApp` works on server-rendered pages, keeps answering after a hidden `Activity` is shown again, and refuses a state that shares objects or leaves holes instead of walking it for hours.

`NumberField` reads typed and pasted numbers with the signs its own format writes (money in Swiss French, Austrian German), in digits of every script and with full-width signs, refuses a pasted number written in another convention as it refuses a typed one, reports a value when a composition is cancelled, matches typed units and radix digits whatever the machine's language, and writes its text again when the locale changes.

`ColorField` channel inputs read a typed fraction and round it, instead of reading `62,5` as 625, and refuse text of the other convention with a message. Colors, `MaskedTextField` text and `MergeView` drafts keep their written order on a right-to-left page; `TextField`'s `controlProps` takes a `dir` for this.

`ChatTranscript` keeps the reader's place, or follows the latest message, when its panel is hidden and shown again.

`Timeline`, `DashboardGrid` and `DiagramCanvas` count what scrolls or pans during a drag as travel. `DiagramCanvas` routes right-angled edges between crossing sides around both nodes, loops an edge between a node's own ports outside the node, sets the labels of parallel vertical edges at different heights, and holds its minimap still during a drag.

`FindBar`, `RelationMatrix`, `SplitView` and the `Table` column resizer leave Ctrl+Enter and Command+Enter to the dialog around them. `MessageComposer` shows its labels again once a narrower font has loaded, and its rich input follows a smaller font. `CommentComposer` with `deferMentions` lists people in a box that had focus before hydration. `SettingsDialog` search and the `PropertyPanel` filter ignore accents.

The reference and shadcn/ui stylesheets mark changed, warned, read-only and disabled states on every `BooleanField` variant, `MultiDateField` and `ExpressionField`, let popovers, hover cards and the color picker scroll on a low screen, break long words in labels, set the links of an `InlineError` on its line, and draw whole focus outlines around scrolling code and tables.
