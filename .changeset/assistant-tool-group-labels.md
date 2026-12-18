---
'@flamboyantengineer/ui-components': minor
---

Chat and ChatParts take `toolGroupLabels`, which reads each automatic group of tool calls (its `kinds`, `statuses` and `isRunning`, `ChatToolGroup`) and labels it (`ChatToolGroupLabels`: `running`, `complete`, `glyphKind`), so an inspection-only group reads "Inspecting…" led by the animated search glyph, then "Inspected" with the still magnifying glass; groups the host leaves alone keep their defaults. `ChatSteps` takes `completeLabel` and `glyphKind`. With `thinkingUntil: 'content'`, a running group at the end of a reply no longer shows a second status line. The `assistant` preset now draws received messages plain by default, the reader's staying in bubbles.
