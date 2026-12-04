---
'@flamboyantengineer/ui-components': minor
---

`EmojiPicker` grids are virtualized by default; pass `virtualized={false}` to render every emoji. A category opens about five times faster. The search finds an emoji typed or pasted as itself, in any skin tone, and builds its index as the picker opens. A new skin tone redraws only the emoji in view instead of rebuilding the grid.
