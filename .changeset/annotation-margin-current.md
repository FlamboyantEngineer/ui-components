---
'@flamboyantengineer/ui-components': minor
---

AnnotationLayer and AnnotationMargin say "current" throughout: `onOpenChange` is now `onOpenKeysChange`, `clearsActiveOnBlur` is `clearsCurrentOnBlur`, the card state's `isActive` is `isCurrent`, and the marks, cards, entries and markers publish `data-current` instead of `data-active`.
