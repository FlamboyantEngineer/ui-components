---
'@flamboyantengineer/ui-components': minor
---

Revise the file-type glyphs and retire four of them.

- `file-document` is Heroicons' document with lines of text and `file-audio` its speaker with sound waves, both without the badge box.
- `file-data`, `file-gerber` and `file-3d-model` now draw their emblem (a code mark, plotted layers, a cube) inside Heroicons' document, like `file-pdf`, instead of the badge box.
- New glyphs `document` (`DocumentGlyph`), `archive-box` (`ArchiveBoxGlyph`) and `film` (`FilmGlyph`), from Heroicons.

Retired glyphs, with the glyph to use instead:

| Retired                            | Use instead                              |
| ---------------------------------- | ---------------------------------------- |
| `file` (`FileGlyph`)               | `document` (`DocumentGlyph`)             |
| `file-text` (`FileTextGlyph`)      | `file-document` (`FileDocumentGlyph`)    |
| `file-archive` (`FileArchiveGlyph`) | `archive-box` (`ArchiveBoxGlyph`)       |
| `file-video` (`FileVideoGlyph`)    | `film` (`FilmGlyph`)                     |

A provider override registered under a retired name no longer applies; register it under the new name. `getFileGlyph` now returns `film` for video files and `document` for unknown types, attachments of kind `archive` and `text` show `archive-box` and `file-document`, and the `edit` tool-call glyph in Chat is named `file-document`.
