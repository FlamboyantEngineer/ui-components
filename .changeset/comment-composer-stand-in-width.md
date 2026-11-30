---
'@flamboyantengineer/ui-components': patch
---

The reference stylesheet, and the shadcn/ui one built on it, gives a comment composer's plain text area standing in for its mention field no width of its own, so a composer sized to its content, such as a card sized to its text, no longer grows when it shows. A host's own sheet gives `textarea.ui-comment-composer__field` the same (`width: 0; min-width: 100%`).
