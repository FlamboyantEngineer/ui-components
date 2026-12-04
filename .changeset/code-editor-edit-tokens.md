---
'@flamboyantengineer/ui-components': patch
---

CodeEditor tokenizes a preset or custom syntax again only around an edit, and checks the whole source once typing pauses, so a key in a long source no longer runs the tokenizer over all of it.
