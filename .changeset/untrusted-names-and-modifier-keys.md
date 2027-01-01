---
'@flamboyantengineer/ui-components': patch
---

A PDF's attached files show and are spoken without direction overrides or control characters, so a name cannot hide its real extension; Save keeps the name as given. File names drop the C1 control characters (U+0080 to U+009F) too. A comment image's alt text is cut at whole characters, never leaving half of an emoji. `MaskedTextField` leaves Backspace and Delete with Alt, Control or Meta (word deletion) to the browser, and `GitGraph` leaves its row keys with a modifier to the browser and the host.
