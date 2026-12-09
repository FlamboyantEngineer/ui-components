---
'@flamboyantengineer/ui-components': minor
---

`ToolbarRow`'s `isPending` is now `isLoading`, publishing `data-loading` instead of `data-pending`: it marks a row whose surface is starting, not an action the reader started. Tools given as data take `isSelected` and `isPending`, so a collapsed toggle tool is a checked item in the "more" menu and a running one shows as pending, as `ActionRow`'s menu does; both rows build their entries with one helper.
