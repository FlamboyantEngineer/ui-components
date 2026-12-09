---
'@flamboyantengineer/ui-components': minor
---

`CharacterGrid` takes `recentCharacters` and `onRecentCharactersChange` for recent characters its owner keeps, and `EmojiPicker` takes `persistKey` to keep its own recent emoji in the provider's storage, so both pickers keep recents the same two ways. `CharacterGrid` publishes `fontFamily`, `fontWeight`, `fontStyle` and `color` as `--ui-character-grid-*` properties on its root instead of inline styles on every cell, and a search shows at most 60 matches.
