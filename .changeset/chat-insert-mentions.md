---
'@flamboyantengineer/ui-components': minor
---

MessageComposerHandle and ChatComposerHandle gain `insertTokens`, which inserts several pills at the caret in order as one undo step, such as people picked in a directory. Tokens take `bare: true` to stand as their label alone, without the `@` or `/`, such as an element a viewer names by its path.
