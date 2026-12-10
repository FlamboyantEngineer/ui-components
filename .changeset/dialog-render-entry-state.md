---
'@flamboyantengineer/ui-components': minor
---

The outermost `Dialog`, `AlertDialog` or `Sheet` drawn by a `DialogHost` `render` entry takes the entry's open state from the host, over its own `isOpen`: a render that passes `isOpen={true}` or ignores its props no longer keeps a closed entry's dialog open and interactive. Its own `onOpenChange` and `onExitComplete` still run beside the host's. A closed `render` entry whose modal never calls `onExitComplete` leaves after `DIALOG_ENTRY_EXIT_LIMIT_MS` (1000 ms, now exported), with a development warning.
