---
'@flamboyantengineer/ui-components': patch
---

Focus helpers read focus through open shadow roots: FocusScope final focus, Section collapse, DockPanel pane switches, PinInput advance, list row removal, file removal, and action overflow now see focus held inside a shadow root, and one shared check decides when focus fell to the page.
