---
'@flamboyantengineer/ui-components': patch
---

`ChoiceGroup` keeps a Tab stop when its value names a choice that is disabled or not listed: focus enters on the first enabled radio.

`ChatList` keeps focus with the reader when its last page loads: Load more hands focus to the first new conversation also when the list then draws only the rows near the view, and to the grid when nothing is left. The accessible name of a conversation follows its last message as it comes, changes and goes.

The chat controller releases the preview picture of a file when its queued message is removed or edited away and when the chat unmounts, and shows the previews again when a hidden chat returns.

`SettingsDialog` shows a refused Save wherever it belongs: a refusal that names a group opens the page the group opens, one that names no section of the dialog shows in the footer, and the same error shown twice opens its page twice. Focus moves to the heading of the page, and a refusal from an opening that was discarded no longer shows in the next.

The search boxes of `SettingsView`, `AssetPicker`, `ChatList`, `FacetList`, `PropertyPanel` and `TransferList` no longer submit a form around them on Enter.

`Steps`, `Wizard`, `SaveStatus`, `PdfViewer` and `TruncationTooltip` keep keyboard focus when the control that holds it goes away or becomes unavailable.

Components that measure themselves keep their last size while they are hidden, so a card, a dock panel or a chart returns in the presentation it had. A growing text area measures again when it shows.

`DashboardGrid` keeps the rows of tiles that are added together.

`Markdown` reads lists more like CommonMark: whether a list is loose, and deeply indented lines that carry a paragraph on.

`HtmlMarkup` and `sanitizeHtml` drop the line break right after a `pre` tag, close open elements as browsers do for more tags a policy may allow, and give links of image maps and forms that open a window no handle on the page.

A `Button` with a tooltip draws the hint again only when the hint changes.

The packaged reference stylesheet fills a button that is on in every variant, shows the spinner of a working button at full strength, edges read-only inputs and text areas in dashes, and fills the reader's own reactions. Components keep their type size on a page with a size of its own. Smaller corrections reach the carousel's focus ring and its current thumbnail in forced colors, the number field's slider marks in forced colors, the search variant of the combobox, select-all in a row of choices, the ends of settings rows, the colors of a ring in `SegmentedBar`, Load more of the chat list and long names of tool calls.
