# Chat Voice

Live voice beside a text chat: the state of a session as plain data, and the controls that show it. The controls and the [Chat Controller](CHAT.md#uic-chat-1214---voice-session) hold no microphone, no connection, no key and no model. The host owns those, does what a command says and reports what happens. No provider is named anywhere, and what one can do is told by capabilities. The [Chat Voice lab](../labs/chat-voice.html) drives a chat with two invented providers.

## UIC-CHAT-VOICE-1 - Session

### UIC-CHAT-VOICE-1.1 - Entry point and states

The voice controls, their prop types and the session's types shall be exported from `@flamboyantengineer/ui-components/chat/voice`, from `/chat` and from the package root. `ChatVoiceState` is `off`, `connecting`, `live`, `standby`, `reconnecting`, `ending`, `disconnected` or `failed`; `isVoiceActive` holds from `connecting` to `ending`, and `isVoiceTalking` for `live` and `standby`. Speaking is no state: `isUserSpeaking` and `isAssistantSpeaking` can both be true.

Implementation: `src/components/chat/voice.ts`, `src/components/chat/chat-voice-model.ts`, `src/components/chat/index.ts`, `src/index.ts`
Verification: `src/components/chat/chat-voice.test.tsx`

### UIC-CHAT-VOICE-1.2 - Microphone

`ChatVoiceMicrophone` is `off`, `requesting`, `capturing`, `muted`, `denied` or `missing`, and changes only when the host reports it, never when the reader presses mute.

Implementation: `src/components/chat/chat-voice-model.ts`, `src/components/chat/chat-voice-engine.ts`
Verification: `src/components/chat/chat-voice-controller.test.ts`

### UIC-CHAT-VOICE-1.3 - Capabilities

`ChatVoiceCapabilities` tells for each thing a session might do whether it is hidden (left out, the default), disabled with the reason (`{ disabledReason }`), or `available`. A hidden one shows no control. A disabled one shows a disabled control that stays focusable and says why.

Implementation: `src/components/chat/chat-voice-model.ts`, `src/components/chat/chat-voice-bar.tsx`, `src/components/chat/chat-voice-controls.tsx`, `src/components/chat/chat-voice-menu.tsx`, `src/components/chat/chat-voice-meter.tsx`, `src/components/chat/chat-voice-start.tsx`, `src/components/chat/chat-voice-hooks.ts`
Verification: `src/components/chat/chat-voice.test.tsx`

### UIC-CHAT-VOICE-1.4 - Setup and status

`ChatVoiceSetup` lists the providers, models, voices, microphones and speakers, each with the chosen one (`selected`), the reason voice cannot start (`unavailable`) and a privacy note. An option can be disabled with a reason; the current option is the one `selected` names, and none when it names none of them. `ChatVoiceMetrics` holds the session's totals as far as the provider tells them; unknown figures are left out, not zero, and a cost is the host's estimate. `ChatVoiceStatus` holds everything the controls show, so they work without a controller, and a `ChatVoiceView` brings the setup, the status, the turns being spoken and `onRequest` together.

Implementation: `src/components/chat/chat-voice-model.ts`
Verification: `src/components/chat/chat-voice.test.tsx`

## UIC-CHAT-VOICE-2 - Commands and events

### UIC-CHAT-VOICE-2.1 - Commands

`ChatVoiceCommand` is what the host is to do: `start` with what is chosen, `end`, the mutes, `interrupt`, the selections, `send-text`, `open-settings`, `camera`, `screen-share` and `retry`. Each comes with the context of its session.

Implementation: `src/components/chat/chat-voice-model.ts`, `src/components/chat/chat-voice-engine.ts`
Verification: `src/components/chat/chat-voice-controller.test.ts`

### UIC-CHAT-VOICE-2.2 - Events

`ChatVoiceEvent` is what the host reports. A turn goes on by pieces (`turn-delta`) or as a whole that may still change (`turn-text`), and ends once with `turn-final`, or with `turn-dropped` when nothing was said. Events wait in a mailbox until the next frame: the newest of each kind of state, level and figure wins, and the pieces of a turn join in order.

Implementation: `src/components/chat/chat-voice-model.ts`, `src/components/chat/chat-voice-mailbox.ts`
Verification: `src/components/chat/chat-voice-controller.test.ts`, `src/components/chat/chat-voice-mailbox.test.ts`

## UIC-CHAT-VOICE-3 - Controls

### UIC-CHAT-VOICE-3.1 - Requests

Each control shall take a `ChatVoiceView` and call its `onRequest` with a `ChatVoiceRequest`; it changes nothing itself.

Implementation: `src/components/chat/chat-voice-bar.tsx`, `src/components/chat/chat-voice-controls.tsx`, `src/components/chat/chat-voice-menu.tsx`, `src/components/chat/chat-voice-meter.tsx`, `src/components/chat/chat-voice-start.tsx`, `src/components/chat/chat-voice-hooks.ts`
Verification: `src/components/chat/chat-voice.test.tsx`

### UIC-CHAT-VOICE-3.2 - Start

`ChatVoiceStart` shall render a small `ghost` icon [Button](BUTTON.md) (`ui-chat-voice-start`) named by the provider string `chatVoiceStart` ("Start voice") with the `microphone` glyph, after the options menu while no session runs. While a session runs it stays, pressed (`aria-pressed`, `data-on`) and disabled, its tooltip saying `chatVoiceIsOn`, so the focus and the row keep their place; the menu then moves to the bar. While voice is `unavailable` it is disabled and its tooltip gives the reason.

Implementation: `src/components/chat/chat-voice-bar.tsx`, `src/components/chat/chat-voice-controls.tsx`, `src/components/chat/chat-voice-menu.tsx`, `src/components/chat/chat-voice-meter.tsx`, `src/components/chat/chat-voice-start.tsx`, `src/components/chat/chat-voice-hooks.ts`
Verification: `src/components/chat/chat-voice.test.tsx`, `e2e/chat-voice.spec.ts`

### UIC-CHAT-VOICE-3.3 - Bar

`ChatVoiceBar` shall render nothing while voice is off without an error. Otherwise it renders a group (`ui-chat-voice-bar`, `data-state`) holding the words (`ui-chat-voice-bar__words`): a line (`__line`) with a meter for each side (`__meters`, `__side` with `data-side`, its glyph `__glyph`) and the state in words (`__headline`), then the error (`__error`), the latest work with how many more there are (`__progress` with a decorative `__spinner`), and what is shared and used (`__quiet`). Its controls (`__controls`) are mute microphone, mute speaker, Interrupt speech, Reconnect now while reconnecting, the options, Dismiss voice error with an error, and End voice; after a disconnection or a failure they are Start voice again and Dismiss. End voice carries `ui-chat-voice-bar__end`, for the danger color. A control keeps the focus while others come and go, and one that goes hands it to the last control. The microphone's glyph is struck through unless it captures, and a microphone that was refused or is missing is said with `data-tone="danger"` on the headline, as is a session that ended. The reference sheet puts the controls on a row of their own in less than 27.5rem (440 px).

Implementation: `src/components/chat/chat-voice-bar.tsx`, `src/components/chat/chat-voice-controls.tsx`, `src/components/chat/chat-voice-menu.tsx`, `src/components/chat/chat-voice-meter.tsx`, `src/components/chat/chat-voice-start.tsx`, `src/components/chat/chat-voice-hooks.ts`, `src/components/chat/chat-voice-words.ts`
Verification: `src/components/chat/chat-voice.test.tsx`, `e2e/chat-voice.spec.ts`

### UIC-CHAT-VOICE-3.4 - Usage

Only known usage shows: the times and the estimate on the bar, and every figure in the menu. A cost is called an estimate (`chatVoiceCost`), with four decimals while it is under 0.1.

Implementation: `src/components/chat/chat-voice-words.ts`
Verification: `src/components/chat/chat-voice.test.tsx`

### UIC-CHAT-VOICE-3.5 - Meter

`ChatVoiceMeter` shall render an image (`ui-chat-voice-meter`, `role="img"`) named by its `label`, with five bars (`__bar`) and the level it draws in the measured property `--ui-chat-voice-level`, from 0 to 1: the given level, steady (0.6) and at rest (0) when only the activity is known, and under reduced motion steady or at rest, so it does not pulse by itself. A bad number is silence. `data-speaking` marks the side that speaks; assistive technology reads the name, never the level.

Implementation: `src/components/chat/chat-voice-bar.tsx`, `src/components/chat/chat-voice-controls.tsx`, `src/components/chat/chat-voice-menu.tsx`, `src/components/chat/chat-voice-meter.tsx`, `src/components/chat/chat-voice-start.tsx`, `src/components/chat/chat-voice-hooks.ts`
Verification: `src/components/chat/chat-voice.test.tsx`

### UIC-CHAT-VOICE-3.6 - Announcements

A change of the state, the microphone, the speaker, sharing or the error shall be announced politely, at most once every two seconds; voice that was never on says nothing. Who speaks, the levels, the work and the usage are not announced, so nothing is read over the voices: the bar's words stay out of the accessibility tree but for the work and the usage, which are plain text.

Implementation: `src/components/chat/chat-voice-bar.tsx`, `src/components/chat/chat-voice-controls.tsx`, `src/components/chat/chat-voice-menu.tsx`, `src/components/chat/chat-voice-meter.tsx`, `src/components/chat/chat-voice-start.tsx`, `src/components/chat/chat-voice-hooks.ts`, `src/components/chat/chat-voice-words.ts`, `src/components/chat/activity-announcer.tsx`
Verification: `src/components/chat/chat-voice.test.tsx`

### UIC-CHAT-VOICE-3.7 - Menu

`ChatVoiceMenu` shall render a small `ghost` icon button (`ui-chat-voice-menu`) named `chatVoiceOptions` ("Voice options") opening a menu (`__menu`) with a submenu (`__submenu`) for each list with an option in it: provider, model, voice, microphone and speaker, each naming its current option. The first three say that a running session starts over (`chatVoiceRestarts`). Below are the camera and the screen as check items, the settings, the usage under `chatVoiceUsage`, and the privacy note. A disabled capability or option stays focusable with its reason. Without any of these it renders nothing. Choosing the current option reports nothing.

Implementation: `src/components/chat/chat-voice-bar.tsx`, `src/components/chat/chat-voice-controls.tsx`, `src/components/chat/chat-voice-menu.tsx`, `src/components/chat/chat-voice-meter.tsx`, `src/components/chat/chat-voice-start.tsx`, `src/components/chat/chat-voice-hooks.ts`
Verification: `src/components/chat/chat-voice.test.tsx`, `e2e/chat-voice.spec.ts`

### UIC-CHAT-VOICE-3.8 - Interrupt and disabled controls

Interrupt speech shall be enabled only while the assistant speaks; its tooltip says that work in progress goes on (`chatVoiceInterruptNote`). With `isDisabled`, every control but End voice and Dismiss refuses, staying focusable.

Implementation: `src/components/chat/chat-voice-bar.tsx`, `src/components/chat/chat-voice-controls.tsx`, `src/components/chat/chat-voice-menu.tsx`, `src/components/chat/chat-voice-meter.tsx`, `src/components/chat/chat-voice-start.tsx`, `src/components/chat/chat-voice-hooks.ts`
Verification: `src/components/chat/chat-voice.test.tsx`

## UIC-CHAT-VOICE-4 - In a chat

### UIC-CHAT-VOICE-4.1 - In a chat

`Chat` with `voice` shall show the start button last among the composer's end controls, before send (`ui-chat__voice-start`), the bar over the composer (`ui-chat__voice-bar`) and the turns being spoken under the messages (`ui-chat__voice-turns`); without it the chat is as it was. A chat over a controller with a `voice` handler gets it in the controller's `props`. During a session the start button reads only the state, so the levels and turns of a live session leave the composer alone.

Implementation: `src/components/chat/chat.tsx`, `src/components/chat/chat-composer.tsx`, `src/components/chat/conversation-composer.tsx`
Verification: `src/components/chat/chat-voice.test.tsx`, `e2e/chat-voice.spec.ts`

### UIC-CHAT-VOICE-4.2 - Turns being spoken

`ChatVoiceTurns` shall show each turn being spoken (`ui-chat-voice-turns__turn`, `data-role`) with "Hearing you…" or "Speaking…" (`__status`) and its text so far (`__text`), for the stylesheet to fade. It is no message: it has no commands, is hidden from assistive technology, announces nothing and marks nothing unread.

Implementation: `src/components/chat/chat-voice-bar.tsx`, `src/components/chat/chat-voice-controls.tsx`, `src/components/chat/chat-voice-menu.tsx`, `src/components/chat/chat-voice-meter.tsx`, `src/components/chat/chat-voice-start.tsx`, `src/components/chat/chat-voice-hooks.ts`
Verification: `src/components/chat/chat-voice.test.tsx`

### UIC-CHAT-VOICE-4.3 - Spoken messages

A message with `isSpoken` shall show in italics, with no visible label, and say "Spoken" to assistive technology in its footer ([UIC-CHAT-TRANSCRIPT-2.16](CHAT-TRANSCRIPT.md#uic-chat-transcript-216---spoken-and-quiet-messages)). The reader's spoken message does not take the view to it as a sent one does, and an assistant's spoken message is not announced while the session is on with its speaker unmuted, since the reader heard it.

Implementation: `src/components/chat/chat-message-view.tsx`, `src/components/chat/use-message-context.ts`, `src/components/chat/chat.tsx`
Verification: `src/components/chat/chat-voice.test.tsx`

### UIC-CHAT-VOICE-4.4 - Typed text

Typed text can go into the session under the rule of [UIC-CHAT-12.16](CHAT.md#uic-chat-1216---spoken-requests-and-typed-text). Elsewhere the text chat answers it.

Implementation: `src/components/chat/chat-voice-engine.ts`, `src/components/chat/chat-engine.ts`
Verification: `src/components/chat/chat-voice-controller.test.ts`

### UIC-CHAT-VOICE-4.5 - Focus when the bar goes

When the bar goes while the focus is in it, `onFocusGone` is called; in a chat the focus goes to the composer.

Implementation: `src/components/chat/chat-voice-bar.tsx`, `src/components/chat/chat-voice-controls.tsx`, `src/components/chat/chat-voice-menu.tsx`, `src/components/chat/chat-voice-meter.tsx`, `src/components/chat/chat-voice-start.tsx`, `src/components/chat/chat-voice-hooks.ts`, `src/components/chat/chat.tsx`
Verification: `src/components/chat/chat-voice.test.tsx`

## Hooks

| Hook                          | Kind     | Values                                                                                     | Description                                                     |
| ----------------------------- | -------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `ui-chat-voice-start`         | root     |                                                                                            | The Start voice button (also `ui-button`).                      |
| `data-on`                     | state    | `true`                                                                                     | While a session runs.                                           |
| `ui-chat-voice-menu`          | root     |                                                                                            | The options button (also `ui-button`).                          |
| `ui-chat-voice-menu__menu`    | slot     |                                                                                            | The options menu (also `ui-menu`).                              |
| `ui-chat-voice-menu__submenu` | slot     |                                                                                            | A list's submenu (also `ui-menu`).                              |
| `ui-chat-voice-bar`           | root     |                                                                                            | The bar, a group.                                               |
| `data-state`                  | state    | `connecting`, `live`, `standby`, `reconnecting`, `ending`, `disconnected`, `failed`, `off` | Where the session stands.                                       |
| `ui-chat-voice-bar__words`    | slot     |                                                                                            | The words before the controls.                                  |
| `ui-chat-voice-bar__line`     | slot     |                                                                                            | The meters and the headline.                                    |
| `ui-chat-voice-bar__meters`   | slot     |                                                                                            | Both sides' meters.                                             |
| `ui-chat-voice-bar__side`     | slot     |                                                                                            | One side's glyph and meter; `data-side` is `input` or `output`. |
| `data-side`                   | state    | `input`, `output`                                                                          | The side a meter measures.                                      |
| `ui-chat-voice-bar__glyph`    | slot     |                                                                                            | A side's microphone or speaker glyph.                           |
| `ui-chat-voice-bar__headline` | slot     |                                                                                            | The state in words; `data-tone` is `neutral` or `danger`.       |
| `data-tone`                   | state    | `neutral`, `danger`                                                                        | The headline's tone.                                            |
| `ui-chat-voice-bar__error`    | slot     |                                                                                            | The error.                                                      |
| `ui-chat-voice-bar__progress` | slot     |                                                                                            | The latest work and how many more.                              |
| `ui-chat-voice-bar__spinner`  | slot     |                                                                                            | The work's decorative spinner (also `ui-spinner`).              |
| `ui-chat-voice-bar__quiet`    | slot     |                                                                                            | What is shared and used.                                        |
| `ui-chat-voice-bar__end`      | slot     |                                                                                            | The End voice button (also `ui-button`).                        |
| `ui-chat-voice-bar__controls` | slot     |                                                                                            | The buttons.                                                    |
| `ui-chat-voice-meter`         | root     |                                                                                            | A meter, an image named by its label.                           |
| `data-speaking`               | state    | `true`                                                                                     | While its side speaks.                                          |
| `ui-chat-voice-meter__bar`    | slot     |                                                                                            | One of its five bars.                                           |
| `--ui-chat-voice-level`       | property |                                                                                            | The level drawn, from 0 to 1.                                   |
| `ui-chat-voice-turns`         | root     |                                                                                            | The turns being spoken.                                         |
| `ui-chat-voice-turns__turn`   | slot     |                                                                                            | One turn; `data-role` is `user` or `assistant`.                 |
| `data-role`                   | state    | `user`, `assistant`                                                                        | Who speaks the turn.                                            |
| `ui-chat-voice-turns__status` | slot     |                                                                                            | "Hearing you…" or "Speaking…".                                  |
| `ui-chat-voice-turns__text`   | slot     |                                                                                            | Its text so far.                                                |
