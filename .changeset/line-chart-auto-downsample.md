---
'@flamboyantengineer/ui-components': minor
---

`LineChart` downsamples a run by itself when it has more points than twice the plot's width in pixels; `downsample={false}` draws every value, and `downsample` still samples every run. Sampling is a single pass over the run.
