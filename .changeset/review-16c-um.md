---
'@flamboyantengineer/ui-components': patch
---

Reference and shadcn/ui stylesheets: a selected comment thread carries a short accent bar at its start, beside its raised ground and shadow, so the open thread stands out among the others.

Reference and shadcn/ui stylesheets: an accent bar stands under the current thumbnail of a carousel, and the row of thumbnails is 5 pixels taller to hold it. Each thumbnail's content is now cut to the rounded corners itself, instead of by its button.

Reference and shadcn/ui stylesheets: the done part of a selected timeline bar is deeper than the rest of the bar, so its progress still shows. It stays light or dark enough for the bar's label to read, through the new token `--ref-tint-text`: the deepest tint of a tone under text, 70% in light and 55% in dark.

Reference and shadcn/ui stylesheets: a read-only switch that is on and a read-only checkbox that is ticked or mixed show their dashed edge, since the fill keeps a pixel inside it. In the shadcn/ui stylesheet a read-only switch that is off has the dashes too, and the thumb of a read-only switch is 4 pixels smaller, so the fill still shows around it.

Reference and shadcn/ui stylesheets: a read-only radio that is selected shows its dashed edge too, with its fill a pixel inside it and its dot 2 pixels smaller.
