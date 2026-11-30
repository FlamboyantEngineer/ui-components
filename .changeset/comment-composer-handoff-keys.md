---
'@flamboyantengineer/ui-components': patch
---

A comment composer with `deferMentions` keeps its plain text area, with focus and whatever is typed, until the mention field taking over has focused itself, so keys typed the moment the box is reached are no longer lost. A rich text box with `autoFocus` and completions lists them from its first keys.
