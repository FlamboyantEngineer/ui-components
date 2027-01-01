---
'@flamboyantengineer/ui-components': patch
---

Fix edge cases of ranges, levels and streams. `SeekBar` reads bounds that are no finite number as `ProgressBar` does, maps a range wider than the largest number over its whole track, and reads a bar of no steps as `0 of 0`. `createEnvelope` starts again from silence when its time goes back and counts a gap between readings as silence, and `measureLevel` stays from 0 to 1 for any gain. Charts write values below 1e-20 with their figures instead of `0`, the Set range dialog fills such bounds with their figures, the reference stylesheet cycles the eight category colors past the eighth series, `appendLinkedSamples` reads an added batch in x order, and a live `LinkedLineChart` follows a `liveSpan` given or changed after it mounts.
