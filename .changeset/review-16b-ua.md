---
'@flamboyantengineer/ui-components': patch
---

Chat list and history menu: above 100 conversations only the rows in view are drawn, so a long list opens and scrolls quickly. The arrow keys, Home, End, typing a title, Tab to the selected conversation and the row menus reach every conversation as before. The list then publishes `data-virtualized`; a stylesheet that lays the rows out as a grid or gives them a margin sets them as blocks with the space inside each row.

Chat transcript: `ChatMessage` skips rendering when its props are the same, so a token streamed into one message no longer draws the others. Pass a new `author` or `quote` object when one changes; a change made in place does not show.

Chat controller: a reply streamed while the page is in the background is written up to four times a second instead of waiting until the page shows.

Comment composer and thread: an image written inside a code span that runs over a line break stays text, as a mention does.

Lists, tables and trees: a collection that waited for a row's menu or field before it began or stopped virtualizing follows as soon as focus returns to a row.

Questionnaire: a form with no questions shows no "Question 1 of 0".
