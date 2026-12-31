---
'@flamboyantengineer/ui-components': minor
---

`VoiceOrb`'s reference look is now flat: white clouds drift over a gradient disc, with no shading. The disc draws in with the level while the reader speaks (`listening`) and swells while the assistant speaks (`speaking`). `useAudioLevel` returns the envelope of the loudness over a `window` (500 ms by default) instead of rising at once and falling gradually, and `createEnvelope` gives hosts the same envelope.
