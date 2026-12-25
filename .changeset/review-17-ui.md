---
'@flamboyantengineer/ui-components': minor
---

A picture in a chat reply shows as a link to its source instead of loading on its own, so a reply steered by what the model read cannot send the conversation to another server. `ChatParts`, `ChatReasoning` and `ChatQuestion` take `images`, and `Chat` takes `messageImages`: `link` is the default, and `show` loads the pictures, for a host that trusts or proxies them.

`RichTextEditor` and the rich-text exports refuse a stored document in which an attribute holds a list that starts with text: a custom node that shows the attribute as its text would have put that list into the page as an element, scripts included.

`MiniApp` takes a `nonce`, which its scripts and stylesheet carry, so a page with a strict content policy runs a mini-app without allowing every inline script.

An image `Attachment` whose thumbnail fails to load shows the file itself, and becomes a chip only when both fail. A picture sent through the chat controller therefore stays a picture after a reload, where its local preview is gone.

Every search that ignores accents finds letters with a stroke and `ß` by the letters a reader without those keys types: `lodz` finds Łódź and `strasse` finds Hauptstraße in tables, trees, filters, people, chats, pickers and `PdfViewer`, and the match is marked.

Completion lists ignore accents and the way an accent is written: `@jose` offers José in the message composer, and so do the completions of text fields, the code editor and the insert menu of the rich text editor.

`Timeline`, the time axis of a chart and `CalendarHeatmap` name their months, days and years in the Gregorian calendar they lay out, in the reader's language, where the locale's own calendar has other months: under `fa-IR` the month that starts on 1 March reads March, no longer Esfand.

The initials of an `Avatar` are letters or digits: "Ana Lopez (Guest)" shows AG and a name in quotation marks or behind an invisible direction mark shows its first letter. An emoji shows only in a name without letters.

Tab in a `CodeEditor` lines up after a tab character, which counts to its next stop, and indenting several lines adds no spaces to lines that hold only spaces.
