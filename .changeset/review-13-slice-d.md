---
'@flamboyantengineer/ui-components': minor
---

Overlays, tabs, messages and locale fixes:

- A server-rendered `Tabs` no longer takes focus when it hydrates.
- A `Dialog` with its own trigger inside a dialog host entry (such as one inside a `Drawer`) stays closed until pressed; only the first dialog outside a trigger takes the entry.
- The menu of a `DropdownMenu` that mounts disabled is named by its button; a press-opened preview card, the composed `Select` popup and a linked reference's preview are named in Chromium too.
- Polite toasts are announced through a live region that `ToastRegion` keeps on the page; a toast's content becomes a live region once shown.
- Plain number arguments in provider messages are formatted in the provider locale; host labels in built-in sentences keep their casing (`Filter City`, `Move all to Chosen`).
- New `itemList(items, type)` provider string; lists and ranges in filter chips, accepted file kinds, avatar group names, timeline predecessors, diagram links, chart readings and period ranges use the provider's list and range text. `diagramOutgoing` and `diagramIncoming` take arrays of labels.
- `ChatDateSeparator` reads its day in the provider time zone; the PDF scroller stays left to right on a right-to-left page.
- Short multi-day time scales tick midnights.
- Drags start no text selection, and every drag surface sets its own `touch-action` (scrollbar and overview thumbs, split view handles, dashboard tile handles, calendar events, chart viewports), so the reference stylesheets no longer carry it.
