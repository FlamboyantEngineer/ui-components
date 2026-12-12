---
'@flamboyantengineer/ui-components': minor
---

Running tool calls of kind read, command, search, fetch and other show their kind's glyph animated (SVG only) in place of the spinner; `animatesGlyph` on `ChatToolCall` and `animatedToolGlyphs` on `Chat` and `ChatParts` (on by default) turn them off, and reduced motion keeps the spinner. The letter glyph's letter now sits centered in its box.
