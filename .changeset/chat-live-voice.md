---
'@flamboyantengineer/ui-components': minor
---

Add live voice to Chat: `useChatController({ voice, voiceSetup, onVoiceSetupChange, onSpokenTurn })` passes each voice command to a host-owned provider and follows the session it reports, and Chat shows a start button and options menu in the composer, a voice bar with meters and controls over it, the turns being spoken under the messages, and the messages they become marked "Spoken". The controls are also exported from the new `./chat/voice` entry (`ChatVoiceStart`, `ChatVoiceBar`, `ChatVoiceMenu`, `ChatVoiceMeter`, `ChatVoiceTurns`), with five view glyphs for microphones, speakers and hanging up.
