---
'@flamboyantengineer/ui-components': minor
---

`MessageScrollerProvider` takes `scrollMode` (`none`, the default, `follow` or `anchor`), in the words of `ChatTranscript`'s `scrollMode`, in place of `autoScroll`: only `anchor` holds a `scrollAnchor` row at the top. The scroller watches its rows with the observers of the window it is drawn in.
