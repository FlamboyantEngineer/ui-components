---
'@flamboyantengineer/ui-components': patch
---

`CodeEditor` opens long sources faster: a preset or custom syntax tokenizer reads only as far as the drawn lines when the editor opens and the rest once typing pauses. A typed key renders the editor once instead of twice, and the gutter keeps measured heights only for the chunks it does not draw.
