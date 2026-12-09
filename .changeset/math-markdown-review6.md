---
'@flamboyantengineer/ui-components': minor
---

`MathField`'s `display` defaults to `inline`, as `MathPreview`'s does; pass `display="display"` for display math. `MathPreview` draws only the renderer's first `<math>` element, as `sanitizeMathMarkup` keeps, so nested math draws once. A streaming `Markdown` heading no longer redraws every block: heading ids are listed only with `headingIdPrefix`, and new ids redraw only blocks that link to a `#fragment`.
