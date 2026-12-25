---
'@flamboyantengineer/ui-components': patch
---

The Enter that confirms an input method candidate (key code 229) no longer runs a `CommandPalette` command or answers a `prompt`. Chat question fields, tool-call approval keys and a modal's Escape use the same shared check.
