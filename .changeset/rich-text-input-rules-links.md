---
'@flamboyantengineer/ui-components': patch
---

`RichTextEditor`: a Markdown mark shortcut (`*…*`, `**…**`, `~~…~~`, `` `…` ``) removes only its delimiters, so links, other marks and hard breaks inside the text stay. The link editor links `localhost:3000` and other host-and-port addresses to `https://`, and says why it refuses an address.
