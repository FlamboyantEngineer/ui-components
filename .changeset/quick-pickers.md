---
'@flamboyantengineer/ui-components': patch
---

Make selects and time zone fields cheaper. A select measures its labels on one shared canvas, keeps the widths by font and text, measures a second time only when fonts were still loading, and renders again with the same `options` without measuring, flattening or redrawing its list. `TruncationTooltip` reads whether text is cut when its tooltip could open, so a select trigger or field label forces no layout and holds no observers while it mounts (expandable text still watches). A closed `TimeZoneField` makes no date format; it builds its list when the pointer or focus reaches it, makes each zone's formats once per locale (ahead of need while the browser is idle), and reads an offset's sign as plus, hyphen or minus sign only.
