---
'@flamboyantengineer/ui-components': minor
---

`CommandPalette` renders only the commands in view on a page of more than 100 commands, with a `virtualized` prop to turn it off (`false`) or on for commands given as children (`true`). At 1,000 commands an arrow key or a typed key now takes about a fifth of the time it did.
