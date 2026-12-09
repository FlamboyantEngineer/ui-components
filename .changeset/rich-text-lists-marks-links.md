---
'@flamboyantengineer/ui-components': patch
---

Rich text editing: `- [ ] ` and `- [x] ` make a task of a list item, and the list buttons turn a bullet or numbered list into a task list and back. Mark shortcuts fire only at word edges (`2*3*4` stays as typed), not inside an open code span, and `***text***` makes bold italic. A typed `name@example.org` links to `mailto:`; `set-link` refuses code text and code blocks, and the link button is disabled there.
