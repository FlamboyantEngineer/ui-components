---
'@flamboyantengineer/ui-components': minor
---

Configure a thread's reply box through `reply`, or supply a custom `composer`. Editable comments have a text source, preserve newer edits during saves and stay mounted through list and layout changes. Threads always expose a body slot. The optional `/comment-thread/formatted` entry renders formatted replies and mention cards directly.

Comment submissions preserve whitespace. Draft history belongs to each draft, mention choices distinguish kinds, and unhandled comment action failures appear inline. Hidden reply boxes defer their rich editor until needed.
