---
'@flamboyantengineer/ui-components': minor
---

Chat questions read more like a decision card. A chosen option of a single-choice question ends with a check glyph (`ui-chat-question__check`), so stylesheets can draw options as rows without radios. An answered card lists each chosen option, with its description and a check, in `ui-chat-question__summary-choices`, `__summary-choice`, `__summary-label` and `__summary-description`, instead of a "You chose …" sentence. The `questionChose` and `questionAnsweredText` strings are removed. The reference and shadcn stylesheets draw the question as a large title over rows split by thin lines, with the chosen row filled and checked.
