---
'@flamboyantengineer/ui-components': patch
---

Chat: a tool call takes one decision while it is stored, also after its card scrolls away; quotes read a message's words without Markdown marks, or its files' names, and never end in half an emoji; the conversation list finds every word of a search in any order, ignoring accents, as the history menu does, and keeps its selection when the host stops controlling it; a question that opens with a table names its card by the table's words; a streamed word no longer draws the header and the composer again, and a reply that holds a mention or a formula is read less often while it streams. `ChatToolGroup` and `ChatToolGroupLabels` are exported from the package root and `./chat/parts` too.

Chat transcript: a message that arrives while the page is hidden is reported as read only once the page shows; every child gets its own key.

Message composer, plain and rich: the shown text stays when the host stops controlling it, and development warns, as in the comment composer.

Comment thread and composer: a plain comment shows tokens quoted in backticks or with a backslash as written, with images on too; an image deleted from a comment stops uploading once the comment is sent.

Markdown: emphasis beside an emoji, reference labels in any script and labels of up to 999 characters follow CommonMark; a lazy `===` line inside inline code shows no backslash; a wide code block can be scrolled by keyboard.

Attribution: only the time that opens the sentence is capitalized. Questionnaire: the answered state follows a form reset.
