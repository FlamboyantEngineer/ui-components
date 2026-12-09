---
'@flamboyantengineer/ui-components': minor
---

Code, compare and text fixes from review 7.

- `compareBlocks` pairs an edited paragraph again when unrelated paragraphs sit beside it, and each paragraph pair gets its own comparison allowance; `diffLines` and friends finish 100,000 mostly different lines in about a second.
- The code tokenizers read an HTML tag split over lines, and a `CodeBlock` with a custom tokenizer redraws streamed lines whose tokens changed.
- Tab leaves a completion list once a lock or a removed source drops its pending lookup.
- `CodeEditor` scrollbars measure with the observer of the window they render in.
- Text matching folds final sigma, and dotless i when accents are ignored.
- Shortcut chords read modifier and key names in any case and by their common other names (`Option`, `Esc`, `Return` and others), and warn in development about a name they cannot read.
- `MessageReference` puts `ref` and `id` on its root. `CodeBlockTitle` no longer takes `id`.
- Seven text patterns (Markdown fences, tool call names, text completions, emoji queries, continuation lines and calendar dates) read in linear time.
- Long `CodeBlock`, `TextDiff`, `MergeView` and `RedlineCompare` content draws a chunk of 50 rows at a time past 100 rows; the other chunks stand in as their plain text (new `window` and `chunk` hooks).
