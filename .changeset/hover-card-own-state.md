---
'@flamboyantengineer/ui-components': patch
---

`HoverCardTrigger` keeps its open state apart from React Aria's tooltips, so a tooltip on a control inside an open card opens on keyboard focus and hover, and the card stays open.
