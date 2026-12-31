# Voice Orb

A round, animated picture of a voice: colored shapes that move by a pattern, at a pace set by what the voice is doing, and swell with how loud it is now. `useAudioLevel` reads that loudness from an analyser the host connects to a microphone or to speech. The [Voice Orb lab](../labs/voice-orb.html) shows every pattern, state, size and color set, and can listen to the reader's microphone.

## UIC-VOICE-ORB-1 - Picture

### UIC-VOICE-ORB-1.1 - Image

`VoiceOrb` shall render a `ui-voice-orb` root with `role="img"`, named by `label`, that takes `id`, `className` and a `ref` to the root. It publishes `state` (`idle` by default, `listening`, `thinking` or `speaking`) as `data-state`, `pattern` (`swirl` by default, `breathe`, `ripple` or `wave`) as `data-pattern` and `size` (`md` by default, `sm` or `lg`) as `data-size`. Its parts are decorative: assistive technology reads only the name.

Implementation: `src/components/voice-orb/voice-orb.tsx`, `src/components/voice-orb/voice-orb-hooks.ts`, `src/components/voice-orb/index.ts`, `src/index.ts`
Verification: `src/components/voice-orb/voice-orb.test.tsx`

### UIC-VOICE-ORB-1.2 - Level

`level` is how loud the voice is now, from 0 to 1. The orb shall publish it as the measured property `--ui-voice-orb-level`, clamped to that range, with 0 for a missing or non-finite number. Under reduced motion a level above 0.05 shows as a steady 0.5 and a quieter one as 0, so the orb does not pulse with every syllable.

Implementation: `src/components/voice-orb/voice-orb.tsx`
Verification: `src/components/voice-orb/voice-orb.test.tsx`

## UIC-VOICE-ORB-2 - Look

### UIC-VOICE-ORB-2.1 - Parts

The orb shall hold two rings (`ui-voice-orb__ring`) and a disc (`ui-voice-orb__body`) with three shapes (`ui-voice-orb__blob`) and a highlight (`ui-voice-orb__glint`), for the stylesheet to draw and move. It sets no color and no motion itself.

Implementation: `src/components/voice-orb/voice-orb.tsx`, `labs/reference/voice-orb.css`
Verification: `src/components/voice-orb/voice-orb.test.tsx`, `e2e/voice-orb.spec.ts`

### UIC-VOICE-ORB-2.2 - Reference look

The reference stylesheet shall draw the disc from three colors, `--ref-voice-orb-color-1` to `--ref-voice-orb-color-3` (the blue, teal and violet category fills by default, which keep their hue in every theme), which a host sets on the orb or any ancestor, and size it by `--ref-voice-orb-size`. The disc and its shapes swell with the level. `swirl` turns the shapes around the middle, `breathe` swells and brightens the disc, `ripple` sends the rings out further the louder the voice, and `wave` stretches the disc one way and then the other. `idle` is slow and paler, `listening` faster, `speaking` faster still and `thinking` fastest. Every part stays inside the orb's box as it moves, so nothing it draws lies under text beside it, apart from a glow. Under reduced motion nothing moves by itself.

Implementation: `labs/reference/voice-orb.css`
Verification: `e2e/voice-orb.spec.ts`

## UIC-VOICE-ORB-3 - Sound

### UIC-VOICE-ORB-3.1 - Reading a level

`useAudioLevel(source, { floor, gain })` shall read `source`, the part of a Web Audio `AnalyserNode` it needs (`fftSize` and `getByteTimeDomainData`), once an animation frame and return its loudness: the root mean square of the waveform times `gain` (3 by default), clamped to 1, and 0 below `floor` (0.02 by default). Without a source it returns 0 and reads nothing; a new source replaces the old one, and unmounting stops reading. The host makes the analyser and connects it; the hook opens no microphone.

Implementation: `src/components/voice-orb/use-audio-level.ts`, `src/components/voice-orb/index.ts`
Verification: `src/components/voice-orb/use-audio-level.test.tsx`

### UIC-VOICE-ORB-3.2 - Smoothing

The level returned shall rise at once and fall by a fifth of the gap each frame, so speech does not flicker, settling on the level heard once within 0.01 of it. A change under 0.01 from the level last returned renders nothing new.

Implementation: `src/components/voice-orb/use-audio-level.ts`
Verification: `src/components/voice-orb/use-audio-level.test.tsx`

## Hooks

| Hook                   | Kind      | Values                                      | Description                             |
| ---------------------- | --------- | ------------------------------------------- | --------------------------------------- |
| `ui-voice-orb`         | root      |                                             | The orb, an image named by its label.   |
| `data-state`           | state     | `idle`, `listening`, `thinking`, `speaking` | What the voice is doing.                |
| `data-pattern`         | attribute | `swirl`, `breathe`, `ripple`, `wave`        | How the orb moves.                      |
| `data-size`            | attribute | `sm`, `md`, `lg`                            | The orb's size.                         |
| `--ui-voice-orb-level` | property  |                                             | How loud the voice is now, from 0 to 1. |
| `ui-voice-orb__ring`   | slot      |                                             | One of the two rings around the disc.   |
| `ui-voice-orb__body`   | slot      |                                             | The disc.                               |
| `ui-voice-orb__blob`   | slot      |                                             | One of the three colored shapes.        |
| `ui-voice-orb__glint`  | slot      |                                             | The highlight on the disc.              |
