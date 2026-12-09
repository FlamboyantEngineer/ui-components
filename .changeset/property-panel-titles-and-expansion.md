---
'@flamboyantengineer/ui-components': minor
---

PropertyPanel: `PropertyGroup`'s `heading` and `PropertyCard`'s `name` are now `title`, as on `PropertySection`, and the card's `ui-property-card__name` slot is `ui-property-card__title`. The panel manages its sections for `onExpandedChange` alone, starting from the sections' own `defaultExpanded` (only the first in an accordion), and `allowsMultipleExpanded` at its default no longer takes over. `PropertySection`'s heading level now follows the enclosing section (one below it, 3 outside any) and is published to the headings inside.
