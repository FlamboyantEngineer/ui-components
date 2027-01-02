# Message Composer

`MessageComposer` writes a chat message or a comment: a text area that grows with its text and sends on the host's chords, which may differ while a reply runs (by default Enter sends, Shift+Enter breaks the line, and while a reply runs Enter queues and Ctrl+Enter sends at once), with a banner (the message being replied to or edited) and the message's attachments above it, a row of the host's controls below it, aligned at its start and end in any number and order (a "+" menu of the host's actions, the attach and emoji buttons, selects, toggles, a model picker, the send button), which shrink to their icons when the row is cramped, completions such as `@` mentions ([Completion List](COMPLETION-LIST.md)), an edit mode with Save and Cancel, recall of earlier messages with the arrows, a draft kept in the provider's storage, and a pending state that turns Send into Stop while a reply streams, or that queues and sends at once. It sits below a [Chat Transcript](CHAT-TRANSCRIPT.md) or a comment thread.

`RichMessageComposer` is its rich mode, on [ProseMirror](https://prosemirror.net) and `@handlewithcare/react-prosemirror`, which stay optional peer dependencies: it is exported only from its own entry point, `@flamboyantengineer/ui-components/message-composer/rich`, so the package root and `MessageComposer` load without them. It shares the plain composer's frame, sending, attaching, editing, recall and draft, and adds mentions and commands as atomic pills, record references as atomic record chips, Markdown as typed with code blocks, and plain-text paste. It sends Markdown text with the pills' token ranges.

## UIC-MESSAGE-COMPOSER-1 - Composing

### UIC-MESSAGE-COMPOSER-1.1 - Text area

`MessageComposer` shall render a `ui-message-composer` root holding a React Aria text area (`ui-message-composer__input`) with the text, controlled by `value` with `onChange` or starting at `defaultValue`, and the caller's `placeholder` and `maxLength` (a native limit on the characters it holds; text its tools or completions insert goes in only as far as it fits, in whole characters, preserving the surrounding draft). The text area grows with its text from `minRows` (1 by default) to `maxRows` (8 by default) rows of its line height, then scrolls; it measures again when its width changes or fonts finish loading. While it measures, the box around the text area keeps its height, so a keystroke never gives a neighbour, such as a transcript above that follows its end, the composer's room for a moment, which would clamp that neighbour's scroll position and stop it following.

Implementation: `src/components/message-composer/message-composer.tsx`, `src/components/message-composer/use-message-composer.ts`, `src/components/message-composer/use-composer-state.ts`, `src/utils/use-auto-grow.ts`
Verification: `src/components/message-composer/message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-1.2 - Sending

In both plain and rich composers, omitting `onSubmit` keeps the input editable, disables the ordinary Send or Save action and prevents its keyboard shortcut from clearing the draft. A supplied `onSubmitNow` remains available while pending.

The send button (`ui-message-composer__action`, a `Button` with the `send` glyph named by the provider string `send`) and the sending chords shall call `onSubmit` with the text and then empty the composer (through `onChange` when it is controlled). `shortcuts` names the chords in [Shortcut](SHORTCUT.md) notation, each action as one chord or a list of chords that all do it (`Ctrl` is Command on macOS): `send` sends while no reply runs, and saves an edit (Enter and Ctrl+Enter by default); `queue` and `sendNow` apply while a reply runs ([UIC-MESSAGE-COMPOSER-3.10](#uic-message-composer-310---queueing-and-sending-now)). Each action takes its default on its own. A key press matches a chord exactly, with no other modifier held, and an Enter no chord takes breaks the line, so Shift+Enter breaks it by default. The first chord of the action that the state's sending uses shows in the button's tooltip and `aria-keyshortcuts`. Blank text is not sent, and the button is disabled (`aria-disabled`, staying focusable so focus survives the switch from Stop), unless `allowsEmptySubmit` is set, as when attachments carry the message. A key that belongs to an input method composition (`isComposing`, or the key code 229 some browsers report as it ends) is left to the input method: it does not send, cancel an edit (Escape) or recall a message (the arrows). Pressing the button keeps focus in the text area. The keys the composer uses have their default prevented and go no further. A chord held down sends once at most: its repeated key presses do nothing, so holding the Enter that picked a completion never sends the message.

Implementation: `src/components/message-composer/composer-frame.tsx`, `src/components/message-composer/composer-tools.tsx`, `src/components/message-composer/composer-keys.ts`, `src/components/message-composer/use-composer-state.ts`, `src/components/shortcut/shortcut-match.ts`, `src/core/glyphs.tsx`, `src/core/strings/content.ts`
Verification: `src/components/message-composer/message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-1.3 - Pending and stopping

While `isPending`, the root shall publish `data-pending` and the composer sends nothing (unless `allowsPendingSubmit`, [UIC-MESSAGE-COMPOSER-3.8](#uic-message-composer-38---sending-while-a-reply-is-pending)), while the text stays editable for the next message. With `onStop`, the same button becomes Stop (the `stop` glyph, named by the provider string `stop`) and calls `onStop`, so keyboard focus on it stays put; without `onStop` it shows the pending spinner.

Implementation: `src/components/message-composer/composer-frame.tsx`, `src/components/message-composer/composer-tools.tsx`
Verification: `src/components/message-composer/message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-1.4 - Disabled

With `isDisabled`, or inside a disabled or read-only fieldset, form or property panel ([UIC-FIELD-10.2](FIELD.md#uic-field-102---shared-disabled-state)), the root shall publish `data-disabled`, the text area is natively disabled, the send and Cancel buttons and the built-in controls (the "+", attach and emoji buttons, selects and toggles) are disabled, and dropped or pasted files are ignored: a file held over it, or over a composer without `onAttach`, shows the not-allowed pointer and is not left to the browser, which would open it. An emoji picker open when the composer turns disabled closes for good ([UIC-EMOJI-PICKER-3.1](EMOJI-PICKER.md#uic-emoji-picker-31---popover)), and text or pills a control inserts while disabled are refused, in both the plain and the rich composer.

Implementation: `src/components/message-composer/composer-frame.tsx`, `src/components/message-composer/use-message-composer.ts`, `src/components/message-composer/rich/rich-message-composer.tsx`, `src/components/message-composer/composer-tools.tsx`, `src/components/message-composer/composer-menu.tsx`
Verification: `src/components/message-composer/message-composer.test.tsx`, `src/components/message-composer/composer-menu.test.tsx`, `src/components/message-composer/composer-insert-locking.test.tsx`

### UIC-MESSAGE-COMPOSER-1.5 - Attachments and controls

`attachments` shall render above the text area in `ui-message-composer__attachments`, and the row of controls (`ui-message-composer__footer`) below the text area: `startControls` in `ui-message-composer__start`, then `endControls` in `ui-message-composer__end`, each in its order, followed by the send button unless the host placed it ([UIC-MESSAGE-COMPOSER-6](#uic-message-composer-6---controls)). The reference stylesheet keeps the attachments on one row with no space above them but the composer's padding: file chips narrow from 220px to 180px, cutting their names and sizes short, and past that the row scrolls sideways rather than wrapping.

Implementation: `src/components/message-composer/composer-frame.tsx`
Verification: `src/components/message-composer/message-composer.test.tsx`, `e2e/message-composer.spec.ts`, `e2e/chat.spec.ts`

### UIC-MESSAGE-COMPOSER-1.6 - Completions

With `completions`, the text area shall autocomplete as a text input does (UIC-COMPLETION-LIST-2.2 to 2.4), with the list (also `ui-message-composer__completions`) opening against the composer's root, above it when there is more room there. While the list is open its keys come first, so Enter inserts a completion and the arrows move through the list. Shift+Enter still breaks the line with the default shortcuts in both composers. `renderCompletion` draws the options' content.

Implementation: `src/components/message-composer/message-composer.tsx`, `src/components/message-composer/use-message-composer.ts`, `src/components/completion-list/text-completions.ts`
Verification: `src/components/message-composer/message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-1.7 - Touch screens

On a device whose primary pointer is coarse (the `(pointer: coarse)` media query, followed as it changes), a bare Enter shall break the line whatever `shortcuts` says, so the on-screen keyboard's Enter key writes several lines and the send button sends; the other chords keep working. When that leaves `send` without a chord, Ctrl+Enter sends, so by default Ctrl+Enter or Cmd+Enter sends and the button's tooltip and `aria-keyshortcuts` show `Ctrl+Enter`. While a reply runs, the default `queue` chord is then the button alone, and Ctrl+Enter sends at once.

Implementation: `src/components/message-composer/composer-keys.ts`
Verification: `src/components/message-composer/message-composer.test.tsx`, `e2e/message-composer.spec.ts`

## UIC-MESSAGE-COMPOSER-2 - Attributes

### UIC-MESSAGE-COMPOSER-2.1 - Hooks and caller attributes

Both composers shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes and `id` to their root, and put their `ref`, focus and keyboard handlers on the input (the text area, or the rich composer's text box). The text area's `ref` stays attached across renders: a callback ref is called again only when the caller passes a new one. The caller's key handlers run for the keys the completion list and the composer (UIC-MESSAGE-COMPOSER-1.2, 3.3 to 3.5, 4.3, 4.5) do not use. The reference stylesheets draw no focus frame on the composer while its input holds focus: the caret shows where typing goes ([UIC-LABS-3.8](LABS.md#uic-labs-38---field-frames)). A control among the composer's own, such as the [Chat Model Picker](CHAT.md) that a closing menu gives focus back to, shows only its own focus ring under keyboard use.

Implementation: `src/components/message-composer/composer-frame.tsx`, `src/components/message-composer/use-message-composer.ts`, `src/components/message-composer/rich/rich-content.tsx`, `labs/reference/message-composer.css`
Verification: `src/components/message-composer/message-composer.test.tsx`, `src/components/message-composer/rich/rich-message-composer.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

### UIC-MESSAGE-COMPOSER-2.2 - Accessibility

The input shall be named by `aria-label`, `aria-labelledby` or else the provider string `message`, and keep its text box role; the send and stop button is named by its command, and the built-in controls by the provider strings `attachFiles`, `insertEmoji`, `composerMenu` (the menu's "+" button), `save` and `cancel`.

Implementation: `src/components/message-composer/use-message-composer.ts`, `src/components/message-composer/composer-tools.tsx`, `src/components/message-composer/composer-menu.tsx`, `src/core/strings/content.ts`, `src/core/strings/composer.ts`
Verification: `src/components/message-composer/message-composer.test.tsx`, `src/components/message-composer/composer-menu.test.tsx`, `e2e/message-composer.spec.ts`

## UIC-MESSAGE-COMPOSER-3 - Conversations

### UIC-MESSAGE-COMPOSER-3.1 - Banner

`banner` shall render first in the composer, above the attachments and the input, in `ui-message-composer__banner`, for the message being replied to or edited.

Implementation: `src/components/message-composer/composer-frame.tsx`
Verification: `src/components/message-composer/composer-frame.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-3.2 - Attaching files

`MessageComposerAttachButton`, placed among the controls, shall render an attach button (`ui-message-composer__attach`, the `attach` glyph, named by the provider string `attachFiles`) that opens the system file chooser for several files, and the composer's `onAttach` receives the chosen files; without `onAttach` it renders nothing. A "+" menu item can open the chooser instead, through the `attachFiles` helper ([UIC-MESSAGE-COMPOSER-5.3](#uic-message-composer-53---actions)). Files dragged onto the composer and dropped there, and files pasted into the input, reach `onAttach` too, instead of the input: while a drag that carries files is over the composer, its root publishes `data-drop-target`. Drags and pastes of text are left to the input, and so is text copied from an application that brings a picture of itself (a clipboard with HTML and non-empty plain text beside its files); a copied file (its name as plain text, no HTML) or a copied image (HTML, no plain text) attaches. Disabling the composer or removing `onAttach` ends any active file drag. Re-enabling starts with no drop target until a file drag enters. The caller renders the attached files in `attachments`.

Both choosers discard outstanding selections when the composer is disabled, `onAttach` is removed, or the draft owner (storage or `persistKey`) or edit session changes. Returning to the same draft or enabling the composer again never revives a stale selection. Renders within one session deliver the files to the latest `onAttach`.

Implementation: `src/components/message-composer/composer-tools.tsx`, `src/components/message-composer/composer-menu.tsx`, `src/components/message-composer/composer-controls.ts`, `src/utils/use-file-drop.ts`, `src/components/message-composer/use-message-composer.ts`, `src/components/message-composer/rich/rich-editor.tsx`, `src/core/glyphs.tsx`, `src/core/strings/composer.ts`
Verification: `src/components/message-composer/composer-frame.test.tsx`, `src/components/message-composer/composer-menu.test.tsx`, `src/components/message-composer/rich/rich-message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-3.3 - Edit mode

While `editValue` is set, the composer shall edit that message: the input shows it in place of the draft (starting again from each new `editValue` object, so a host restarts the edit for another message with equal words by passing a new object), the root publishes `data-editing`, the action button becomes Save (the `save` glyph, named by the provider string `save`) with the same chord, and a Cancel button before it (`ui-message-composer__cancel`, named by the provider string `cancel`) and Escape call `onCancel`. Saving calls `onSubmit` with the edited message and leaves the draft as it was; clearing `editValue` shows the draft again. The completion list's Escape comes first.

Implementation: `src/components/message-composer/use-composer-state.ts`, `src/components/message-composer/composer-keys.ts`, `src/components/message-composer/composer-frame.tsx`, `src/components/message-composer/composer-tools.tsx`
Verification: `src/components/message-composer/use-composer-state.test.tsx`, `src/components/message-composer/rich/rich-message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-3.4 - Editing the last message

With `onEditLast`, the Up arrow (without modifiers) in an empty composer that is not editing shall call `onEditLast`, so the host can start editing the reader's last message; elsewhere the arrows move the caret.

Implementation: `src/components/message-composer/use-composer-state.ts`, `src/components/message-composer/composer-keys.ts`
Verification: `src/components/message-composer/use-composer-state.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-3.5 - Recalling earlier messages

With `history` (the reader's earlier messages, oldest first) and without `onEditLast`, the Up arrow in an empty composer shall show the newest entry with the caret at its end, and each further Up an older one, staying on the oldest; Down shows newer entries and, past the newest, empties the composer again. The arrows recall only while the composer is empty or shows a recalled entry the reader has not changed: the first manual change ends recall, including a token edit or an edit later undone. The arrows move the caret until the composer is empty again. Changing draft owner resets the history position even when the text matches. A recalled entry becomes the draft (through `onChange`). The plain composer's `history` holds texts; the rich composer's holds messages (`{ text, tokens }`), and a recalled message shows its pills again and is sent with its tokens.

Implementation: `src/components/message-composer/use-composer-state.ts`, `src/components/message-composer/composer-keys.ts`
Verification: `src/components/message-composer/use-composer-state.test.tsx`, `src/components/message-composer/rich/rich-message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-3.6 - Draft

With `persistKey`, the uncontrolled draft (its text and the rich composer's tokens, stored as the message's JSON so both composers read it) shall be kept in the provider's storage under that key as the reader writes: the draft itself changes with each keystroke, while storage hears of it once typing pauses for `DRAFT_WRITE_DELAY` (300 ms) and at once when focus leaves the input, the key changes, the composer unmounts or the page hides ([UIC-PROVIDER-6.3](PROVIDER.md#uic-provider-63---delayed-writes)), so typing makes no storage write per key press. The composer starts from the stored draft (else `defaultValue`), reads the draft of a new key when the key changes, and removes the key from storage (`removeItem`) once the draft is empty, after sending or clearing, so a host with one key per conversation keeps no key for drafts nobody is writing. A stored value that is not a message is ignored. Editing leaves the stored draft alone. The rich composer's undo history, selection and completion state belong to the draft's owner, its `persistKey`, the provider's storage and the message being edited: another owner starts them afresh even when its text equals the text shown, so undo never brings back another draft's text, while renders under the same owner keep them.

A controlled draft skips storage reads and writes. When control ends without a `persistKey`, keep the latest controlled draft without calling `onChange` ([UIC-COMPOSITION-5.1](COMPOSITION.md#uic-composition-51---controllable-values)). When control ends with a `persistKey`, read the current saved draft for that key, falling back to the default if it is missing or unreadable.

Implementation: `src/utils/use-draft-storage.ts`, `src/components/message-composer/use-composer-state.ts`, `src/components/message-composer/composer-message.ts`, `src/core/provider.tsx`
Verification: `src/components/message-composer/use-composer-state.test.tsx`, `src/components/message-composer/rich/rich-message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-3.7 - Emoji

`MessageComposerEmojiButton`, placed among the controls, shall render an emoji button (`ui-message-composer__emoji`, the `emoji` glyph, named by the provider string `insertEmoji`) that opens an [Emoji Picker](EMOJI-PICKER.md) in a popover. The chosen emoji (a custom emoji as its `:shortcode:`) replaces the input's selection, and once the picker has closed and given focus back to the button, focus returns to the input with the caret after the emoji.

Implementation: `src/components/message-composer/composer-tools.tsx`, `src/components/message-composer/use-message-composer.ts`, `src/components/message-composer/rich/rich-content.tsx`, `src/utils/use-focus-handback.ts`, `src/core/strings/composer.ts`
Verification: `src/components/message-composer/composer-frame.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-3.8 - Sending while a reply is pending

With `allowsPendingSubmit`, a pending composer shall send as it does when not pending (the `queue` chords and the button), for a host that queues the message until the reply ends. Its one action button is then Send (without the pending spinner) while there is something to send or a sent message waits for the host ([UIC-MESSAGE-COMPOSER-3.9](#uic-message-composer-39---accepting-a-message)), and Stop (with `onStop`) while there is not, so keyboard focus on it stays put as it switches.

Implementation: `src/components/message-composer/composer-frame.tsx`, `src/components/message-composer/use-message-composer.ts`, `src/components/message-composer/rich/rich-message-composer.tsx`
Verification: `src/components/message-composer/message-composer.test.tsx`, `src/components/message-composer/rich/rich-message-composer.test.tsx`

### UIC-MESSAGE-COMPOSER-3.9 - Accepting a message

`onSubmit` may return a promise that settles once the host accepts the message or refuses it. While it is pending, the root publishes `data-submitting`, the action button is disabled (`aria-disabled`, staying focusable) and, once the promise has been pending for 400 ms, shows itself busy (its pending spinner, [UIC-BUTTON-2.2](BUTTON.md#uic-button-22---pending), named by the provider string `sending`, or `saving` while it saves an edit), so a slow host never looks stalled, and the composer sends nothing more from the same draft, however often the reader presses it or the chord; the text stays editable. Once the promise resolves, the draft empties (through `onChange` when it is controlled) unless the reader has changed it since, even back to the words sent: those words are a newer message. When it rejects, or `onSubmit` throws, the message stays, the composer may send again, and `onSubmitError` receives the error (without `onSubmitError` the error is rethrown). With `persistKey`, a message belongs to the draft it was sent from, which the key and the provider's storage adapter name together (a controlled draft, held by the host, only by its key): under another key or another adapter the composer is not held, even where that draft holds the same text, and once the message is accepted the draft that is shown now empties only if it is the one the message was sent from and still holds that message; otherwise only the stored draft it was sent from empties (its key is removed), in the adapter it was sent from, if it still holds that message. A composer that unmounts while its message waits settles the same way, emptying only that stored draft. A refusal keeps every draft and still goes to `onSubmitError`. An `onSubmit` that returns nothing is accepted at once. An edit settles the same way, and stays for the host to end.

Edits to another draft leave acceptance of the sent draft independent, even when the reader returns to it before acceptance. Retyping the same words in the sent draft preserves them even if the reader switches away again before acceptance.

An accepted submission under a hidden React `Activity` clears its matching stored text at once. The composer reconciles the retained draft on reveal, clearing only unchanged text under the original owner. Acceptance after reveal follows the same checks. An unmounted composer never asks a detached controller to clear its draft.

Implementation: `src/utils/use-draft-submission.ts`, `src/components/message-composer/use-composer-state.ts`, `src/components/message-composer/composer-frame.tsx`
Verification: `src/components/message-composer/use-submission.test.tsx`

### UIC-MESSAGE-COMPOSER-3.10 - Queueing and sending now

While `isPending`, the composer shall answer to the `queue` and `sendNow` chords of `shortcuts` instead of `send` (an edit still saves with `send`): `queue` (Enter by default) sends through `onSubmit` as [UIC-MESSAGE-COMPOSER-3.8](#uic-message-composer-38---sending-while-a-reply-is-pending) says, for the host to queue, and `sendNow` (Ctrl+Enter by default) calls `onSubmitNow` with the message, for a host that steers with the message ahead of its queue. A chord in both lists queues. Resolve conflicts by platform keys, including aliases, before choosing the immediate shortcut to advertise. `onSubmitNow` sends while pending even without `allowsPendingSubmit`, settles as `onSubmit` does ([UIC-MESSAGE-COMPOSER-3.9](#uic-message-composer-39---accepting-a-message)) and empties the composer; it sends nothing blank (unless `allowsEmptySubmit`), while editing, while disabled or while a sent message waits for acceptance. Without `onSubmitNow`, the `sendNow` chords send as `queue` does. Once no reply runs, only `send` sends.

Implementation: `src/components/message-composer/composer-keys.ts`, `src/components/message-composer/use-composer-state.ts`, `src/utils/use-draft-submission.ts`, `src/components/message-composer/use-message-composer.ts`, `src/components/message-composer/rich/rich-message-composer.tsx`
Verification: `src/components/message-composer/message-composer.test.tsx`, `src/components/message-composer/rich/rich-message-composer.test.tsx`, `e2e/message-composer.spec.ts`

## UIC-MESSAGE-COMPOSER-4 - Rich mode

### UIC-MESSAGE-COMPOSER-4.1 - Entry point and engine

`RichMessageComposer` shall be exported only from `@flamboyantengineer/ui-components/message-composer/rich`, with its prop and message types; only modules under `src/components/message-composer/rich/` import ProseMirror and `@handlewithcare/react-prosemirror`, so neither the package root nor `MessageComposer` loads them and applications without the rich mode install none of them. `Chat`, which composes the rich mode, is likewise exported only from its own entry point ([UIC-CHAT-1.1](CHAT.md#uic-chat-11---entry-point)). No public declaration exposes their types. The host stylesheet gives the input ProseMirror's required rules, as the reference partial does.

Only four entry points reach the optional peers (`@handlewithcare/react-prosemirror`, `react-reconciler` and the `prosemirror-*` packages): `/rich-text-editor`, `/message-composer/rich`, `/chat` and `/comment-composer/rich`, whose comment mentions draw the rich editor alone (`RichMessageField`, the editor without the composer's frame, keys or sending; [UIC-COMMENT-COMPOSER-2.1](COMMENT-COMPOSER.md#uic-comment-composer-21---suggestions)); the package root, `/core` and every other entry point reach none. `prosemirror-view` is the only exact peer (and development) version because `@handlewithcare/react-prosemirror` itself requires that exact version; the pins move together with the React view. The React view's peer range stops below the first release that requires a newer `prosemirror-view` (`>=3.2.11 <3.4.0` while the pin is 1.42.3), so npm installs the package without a peer conflict.

Implementation: `src/components/message-composer/rich/index.ts`, `src/components/message-composer/rich/rich-message-composer.tsx`, `package.json`, `README.md`
Verification: `src/components/message-composer/message-composer.test.tsx`, `test/package.test.ts`

### UIC-MESSAGE-COMPOSER-4.2 - Rich text box

`RichMessageComposer` shall render the plain composer's frame (UIC-MESSAGE-COMPOSER-1.2 to 1.5, 1.7, 3.1 to 3.7) around an editable multi-line text box (`ui-message-composer__input`, role `textbox`, `aria-multiline="true"`, named as UIC-MESSAGE-COMPOSER-2.2 says) that publishes React Aria's `data-focused`, `data-focus-visible`, `data-hovered` and `data-disabled`, and grows from `minRows` to `maxRows` rows of its line height, then scrolls. Its value is a message, `{ text, tokens }`: Markdown text with a line per paragraph, code blocks between backtick fences (three, or one more than the longest run of backticks in the code, so a fence inside the code never closes the block, however many runs the code holds; reading, a line of at least the opening fence's backticks closes it, as in CommonMark, and an opener no line closes stays text; reading takes time linear in the text's lines and tokens, however many fences stay open), and pills as their text (`@` or `/` and the label), with each pill's range, kind, id and label in `tokens`; it is controlled by `value` with `onChange` or starts at `defaultValue`, and `editValue` is a message too. While the text box is empty its first line carries `ui-message-composer__placeholder` and `data-placeholder` with `placeholder`, which the text box also exposes as `aria-placeholder`. With `isDisabled` the text box is not editable and carries `aria-disabled`.

Implementation: `src/components/message-composer/rich/rich-message-composer.tsx`, `src/components/message-composer/rich/rich-editor.tsx`, `src/components/message-composer/rich/rich-content.tsx`, `src/components/message-composer/rich/composer-schema.ts`, `src/components/message-composer/rich/composer-markdown.ts`
Verification: `src/components/message-composer/rich/rich-message-composer.test.tsx`, `src/components/message-composer/rich/composer-markdown.test.ts`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-4.3 - Pills

Mentions, commands, record references and host trigger entries ([UIC-MESSAGE-COMPOSER-4.13](#uic-message-composer-413---host-triggers)) shall sit in the text as atomic pills (`ui-message-composer__pill`, `data-kind` `mention`, `command`, `reference` or `trigger`): inline nodes that cannot be edited inside, that the caret steps over, whose text (`@Maria Santos`, `/summarize`) assistive technology reads as their label; a reference's pill holds its record chip ([UIC-MESSAGE-COMPOSER-4.9](#uic-message-composer-49---record-references)). Undo and redo restore and remove pills like any other edit. Backspace right after a pill, or Delete right before it, removes the whole pill at once and announces "Maria Santos removed" (the provider string `removedFromMessage`) in a polite status.

Implementation: `src/components/message-composer/rich/composer-schema.ts`, `src/components/message-composer/rich/composer-pill.tsx`, `src/components/message-composer/rich/composer-commands.ts`, `src/components/message-composer/rich/rich-content.tsx`, `src/core/strings/composer.ts`
Verification: `src/components/message-composer/rich/rich-message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-4.4 - Mention and command completions

With `mentions` (`{ id, label, description?, src?, initials?, colorKey? }`) or `commands` (`{ id, label, description?, onRun? }`), typing `@` or `/` at the start of a line or after a space, outside a code block, shall open the composer's completion list (`ui-message-composer__completions`, against the root as UIC-MESSAGE-COMPOSER-1.6 says) with the mentions or the commands whose label matches the query typed after the trigger (UIC-COMPLETION-LIST-2.1, keeping a label equal to the query; all of them for an empty query), mentions drawn as a `UserIdentity` and commands as `/label` with their description. It opens only while the text box has focus. Its keys follow UIC-COMPLETION-LIST-2.3 without Ctrl+Space: the arrows move the active option, wrapping, Enter or Tab without Shift insert it as a pill followed by a space in place of the trigger and query once the list is on screen (UIC-COMPLETION-LIST-2.8), and Escape closes the list until the next edit, caret move or Tab. The text box autocompletes from a list (`aria-autocomplete`, `aria-haspopup`, and while open `aria-controls` and `aria-activedescendant`). A chosen command is sent as a command token for the host to act on; a command with `onRun` instead runs it when chosen, removing the trigger and query and inserting nothing, and keeps the focus in the text box.

Implementation: `src/components/message-composer/rich/use-rich-completions.ts`, `src/components/message-composer/rich/rich-content.tsx`
Verification: `src/components/message-composer/rich/rich-message-composer.test.tsx`, `src/components/message-composer/rich/composer-triggers.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-4.5 - Code blocks

Typing ``` at the start of a line shall turn it into a code block (`ui-message-composer\_\_code-block`, a `pre`), which Backspace right after typing turns back into the backticks. In a code block, Enter and Shift+Enter add a line and keep every space, and only a sending chord with Ctrl or Cmd (Ctrl+Enter by default) sends; the Down arrow at the end of the last code block leaves it for a new line below, where the chord sends again; Backspace in an empty code block turns it back into a line. Pills and completions do not occur in code.

Implementation: `src/components/message-composer/rich/composer-commands.ts`, `src/components/message-composer/rich/rich-content.tsx`
Verification: `src/components/message-composer/rich/rich-message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-4.6 - Markdown shortcuts

The composer shall have no toolbar and no formatting: the text is Markdown as typed. Ctrl+B (Cmd+B) wraps the selection in `**` and Ctrl+I (Cmd+I) in `_`, keeping the wrapped text selected, or puts a pair around the caret; in a code block they do nothing. Ctrl+Z (Cmd+Z) undoes and Ctrl+Shift+Z or Ctrl+Y redoes; Ctrl+Shift+Z with nothing to redo does nothing, also with Caps Lock on, which sends a lower-case `z` with Shift.

Implementation: `src/components/message-composer/rich/composer-commands.ts`, `src/components/rich-text-editor/history-keys.ts`
Verification: `src/components/message-composer/rich/rich-message-composer.test.tsx`

### UIC-MESSAGE-COMPOSER-4.7 - Copy and paste

Pasted text shall go in as the clipboard's plain text, keeping every space, tab and line: in a code block as one run, elsewhere a line per paragraph. Pasted HTML becomes that plain text, without its formatting. Pasted files go to `onAttach` (UIC-MESSAGE-COMPOSER-3.2), unless they come with copied text, which pastes as text. Copied and cut text is what a paste reads back: a line per paragraph, pills as their text and whole code blocks between their fences; text copied from within one block, or from part of a code block, goes without fences.

Implementation: `src/components/message-composer/rich/composer-commands.ts`, `src/components/message-composer/rich/composer-markdown.ts`, `src/components/message-composer/rich/rich-editor.tsx`
Verification: `src/components/message-composer/rich/rich-message-composer.test.tsx`, `src/components/message-composer/rich/composer-markdown.test.ts`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-4.8 - Sending

When a submit handler is present, the send button and the submit chord (UIC-MESSAGE-COMPOSER-1.2 and 1.7) shall call `onSubmit` with the message, `{ text, tokens }`, and then empty the composer. During an input method composition the composer leaves every key to it (the Enter that confirms it never sends); otherwise keys go first to the open completion list, then Enter alone adds a line in a code block, then the composer's keys (the chord, Escape, the recall arrows, the pill keys), then the editor's own keys and the caller's handlers. Before each key the composer reads a selection change the editor has not heard of yet, so a key pressed right after a caret move acts at the new caret.

Implementation: `src/components/message-composer/rich/rich-content.tsx`, `src/components/message-composer/composer-keys.ts`
Verification: `src/components/message-composer/rich/rich-message-composer.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-4.9 - Record references

A token of kind `reference` shall stand for a record the host names: `id` is its opaque identity, `label` the text the reference shows (in the message's text, without a trigger character), and the optional `recordType` the host's kind or scope for it. The composer neither reads nor fetches the record. Its pill draws a neutral `MessageReference` whose default label is the token label, with what `getReference({ id, label, recordType })` returns for it each time it draws (its label override, name, icon, link, supporting content or preview); without `getReference`, or when it returns nothing, the chip shows only the label. A link reaches the record through the provider's link renderer, and the editor leaves presses and keys in the chip to it. While the composer is editable the chip has its remove button, which removes the reference and returns focus to the text box. References mix with text and other pills on any line, and a message of references alone is not blank. The message's tokens carry each reference's `id`, `label` and `recordType` through `onChange`, `onSubmit`, a failed send ([UIC-MESSAGE-COMPOSER-3.9](#uic-message-composer-39---accepting-a-message)), `editValue` and the stored draft ([UIC-MESSAGE-COMPOSER-3.6](#uic-message-composer-36---draft)), which ignores a stored message whose tokens have another kind or a `recordType` that is not text. In a code block, or in the plain composer, a reference goes in as its label. Copying from the text box copies the reference's label as plain text.

Implementation: `src/components/message-composer/composer-message.ts`, `src/components/message-composer/rich/composer-pill.tsx`, `src/components/message-composer/rich/composer-schema.ts`, `src/components/message-composer/rich/composer-markdown.ts`, `src/components/message-composer/rich/rich-editor.tsx`
Verification: `src/components/message-composer/rich/composer-pill.test.tsx`, `src/components/message-composer/rich/composer-markdown.test.ts`

### UIC-MESSAGE-COMPOSER-4.10 - Inserting from outside the composer

`handleRef` shall receive a `MessageComposerHandle` for the host's own controls, such as a "+" button beside a record in a sidebar. `insertToken({ kind, id, label, recordType? })` adds the token to the draft as a pill (a record reference as its chip, UIC-MESSAGE-COMPOSER-4.9), in one transaction that is an undo step of its own, without replacing anything: at the caret, or where the caret was when the text box lost focus; after the selection when there is one, keeping the selected text; at the end of the draft when the text box has had no caret since the draft was shown (on mount, after sending, recalling or a change of `persistKey`); and on a new line after a code block when the caret is in one. A space separates the pill from a word right before it, and one follows it unless a space does already. The text box then takes focus with the caret after the pill, and `onChange` reports the message. It returns `inserted`, or changes nothing and returns why: `disabled` with `isDisabled`, `editing` while `editValue` is set, `submitting` while a sent message waits for the host to accept it (UIC-MESSAGE-COMPOSER-3.9), or `unavailable` when the editor is not mounted. While a reply is pending the pill goes in as typing does. `getDraft()` returns the draft as it is now, `{ text, tokens }`, also while another message is being edited, so a host can tell which tokens the draft holds, and `getValue()` returns what the text box shows now: the message being edited while `editValue` is set, else the draft; removing a pill reports through `onChange` like any edit.

`insertTokens(tokens)` does the same for several tokens at once, such as people picked in a directory: each becomes its own pill, in order, each followed by a space, so `[Ada Lee, Sam Rivera]` reads `@Ada Lee @Sam Rivera `, all in one transaction and one undo step; it refuses as `insertToken` does and then inserts none of them, and an empty list changes nothing. A token's `id` and `label` may be any strings: no `mentions` list or registration is needed. A token with `bare: true` stands as its label alone, without its trigger character, as for an element a viewer names by its path (`sheet:C4:pin2` rather than `@sheet:C4:pin2`); it keeps `bare` through `onChange`, `onSubmit`, `editValue` and the stored draft, and each inserted pill is removed whole by Backspace like any other ([UIC-MESSAGE-COMPOSER-4.3](#uic-message-composer-43---pills)). `insertToken(token)` is `insertTokens([token])`.

Implementation: `src/components/message-composer/rich/use-composer-handle.ts`, `src/components/message-composer/rich/composer-commands.ts`, `src/components/message-composer/rich/rich-content.tsx`
Verification: `src/components/message-composer/rich/use-composer-handle.test.tsx`

### UIC-MESSAGE-COMPOSER-4.11 - Selection and ranges

Both composers shall put `inputId` on their text box, apart from the root's `id`. The rich composer shall measure selections and ranges as `{ start, end }` offsets in the shown message's `text`, in UTF-16 code units, over the Markdown as sent: a line break between lines, a code block's fence lines, and each pill's whole raw text. A token is atomic: no caret stands inside it. A selection over the whole document (Ctrl or Cmd+A) measures as the whole text, from 0 to its length, whatever its first and last blocks are. The handle (UIC-MESSAGE-COMPOSER-4.10) adds the following:

- `getSelection()` returns the selection, or the caret as a collapsed range. It keeps the last selection while focus is in a menu or another control, and returns `null` without a mounted editor.
- `setSelection(range)` selects a range without taking focus. An end inside a pill moves out of it: the start to the pill's start, the end to its end, and a caret to the nearer side.
- `replaceRange(range, content)` replaces a range of the draft with plain text, or with a fragment `{ text, tokens }` whose tokens lie in the fragment's own text. A pill the range cuts is replaced whole. When drawing an incoming draft or inserting a replacement fragment, the editor ignores empty, reversed, non-integer and out-of-bounds token ranges. An overlapping fragment token is also dropped. The surrounding draft text and later valid tokens keep their positions. A token on a line of a code block stays text. The replacement is one transaction and one undo step of its own. Undo restores the text and the tokens. Afterwards the caret stands after the new content, the text box takes focus and `onChange` reports the message.
- `replaceSelection(content)` does the same in place of the selection, or of the selection the text box had when it lost focus.
- `focus()` focuses the text box and keeps its selection.

`replaceRange` and `replaceSelection` change nothing and return why: `disabled`, `editing`, `submitting` or `unavailable`, as `insertToken` does. They return `invalid` for a range outside the text or out of order. Otherwise they return `applied`. `setSelection` returns only `applied`, `invalid` or `unavailable`.

`onSelectionChange` shall hear the selection in the same offsets whenever it moves: by the reader, an edit, the handle or a new value.

A value from outside (a controlled value that differs from the shown text, a host's projection of it, a recalled entry or a sent message) shall keep the selection's place in the text. Text before the change keeps its offset, text after it moves with the text, and a caret at the end stays at the end. A caret at an insertion follows the inserted text, and a caret inside text the value rewrote keeps its offset there. The history still starts afresh. Another draft owner (`persistKey`, storage or `editValue`) starts afresh with the caret at the end.

Implementation: `src/components/message-composer/rich/composer-offsets.ts`, `src/components/message-composer/rich/composer-edits.ts`, `src/components/message-composer/rich/use-composer-handle.ts`, `src/components/message-composer/rich/rich-editor.tsx`, `src/components/message-composer/rich/rich-content.tsx`, `src/components/message-composer/use-message-composer.ts`
Verification: `src/components/message-composer/rich/composer-edits.test.ts`, `src/components/message-composer/rich/composer-selection.test.tsx`, `e2e/message-composer-ranges.spec.ts`

### UIC-MESSAGE-COMPOSER-4.12 - Interceptable paste

With `onPaste`, pasted text (not files) shall go first to `onPaste({ text, range })`, with the range it replaces as UIC-MESSAGE-COMPOSER-4.11 measures it. The composer acts on the answer:

- `undefined`, or a handler that throws: the composer pastes the plain text itself (UIC-MESSAGE-COMPOSER-4.7).
- `null`: the paste is refused and nothing changes.
- A fragment `{ text, tokens }`: the fragment replaces the range, as `replaceRange` does.
- A promise: the plain text goes in at once, and the composer keeps the pasted text's range through later edits. A fragment the promise resolves to then replaces that text, as an undo step of its own that keeps the reader's selection where it maps. Undo brings back the pasted text.

A late answer changes nothing when any of these holds:

- The promise resolves to `null` or `undefined`, or rejects. A rejection is handled, never unhandled.
- The pasted text was changed or removed.
- The draft's owner changed, or a message was sent, recalled or edited.
- A value from outside replaced the document.
- The composer is disabled or submitting.
- The composer unmounted.

So a late answer never writes into another draft or conversation. However the promise settles, the composer stops keeping that paste's range, without an undo step of its own, so a long-lived draft holds no record of pastes that have settled.

Implementation: `src/components/message-composer/rich/composer-paste.ts`, `src/components/message-composer/rich/rich-editor.tsx`, `src/components/message-composer/rich/composer-commands.ts`
Verification: `src/components/message-composer/rich/composer-selection.test.tsx`, `src/components/message-composer/rich/composer-paste.test.ts`, `e2e/message-composer-ranges.spec.ts`

### UIC-MESSAGE-COMPOSER-4.13 - Host triggers

`triggers` shall add the host's own vocabularies beside `@` mentions and `/` commands. A trigger has these fields:

- `id`: the vocabulary's stable identity.
- `character`: the one character that opens it.
- `getCompletions(query, { signal })`: answers with entries at once or through a promise.
- `allowsSpaces` (optional): lets the query hold spaces.
- `getIcon(token)` (optional): the icon for its token chips.
- `label` (optional): names its list. The provider's `suggestions` string names it otherwise.

An entry has these fields:

- `id`: its opaque identity.
- `label`: shown in the list and on the chip.
- `text` (optional): the raw text the token stands for. It defaults to the character and the label.
- `description`, `icon` and `recordType` (optional).

A trigger whose character is `@` or `/` takes that character from `mentions` or `commands`. The vocabularies otherwise share one draft.

Typing a trigger's character at the start of a line or after a space, outside code, shall open the composer's completion list (UIC-MESSAGE-COMPOSER-4.4) for the query typed after it, up to the caret. The query ends at a pill, and at a space unless the trigger allows spaces.

The composer asks the source only while the list is wanted: the text box has focus and the list is not dismissed. It asks again whenever the query, the trigger (its `id`, `character`, `allowsSpaces` or `label`, or the entries of `mentions` or `commands`) or the draft's owner changes, but not when the host only passes equal triggers or lists again, as an inline array or a new `getCompletions` function does on each of its renders: the open list and its pending question stay, and the next question goes to the latest `getCompletions`; and when the list is wanted again after Escape (the next edit, caret move or Tab) or a return of focus, even for the same query. Each time, it aborts the `signal` of the question before. Escape, focus leaving the text box and unmounting abort the current question too, and its late answer never shows, not even once the list reopens. Pressing an option keeps focus, so the chosen entry stays. The answer is handled as follows:

- A synchronous answer shows at once.
- While a later answer is on its way, the list shows only the provider's `loading` string for that query, never an older query's options.
- An answer for a query that is no longer current is ignored, so answers arriving out of order never show. So is an answer that arrives after the caret left the query, the list was dismissed, focus left or the composer unmounted.
- A rejection or a synchronous throw shows the provider's `actionFailed` string, and nothing goes unhandled.
- An empty answer shows `noResults`, except for a query holding a space in a trigger that allows spaces: the list closes, and the composer asks nothing more while the reader types on after that query from the same trigger character, so a name nobody has stops the search.

While the list shows no option, Enter and Tab wait (so Enter does not send) and Escape closes the list. With options, the list's keys are those of UIC-MESSAGE-COMPOSER-4.4. Home, End and the side arrows stay with the caret, and moving the caret off the query closes the list. Pressing an option keeps the caret.

The chosen entry replaces the character and the query with a token, followed by a space: `kind` `trigger`, the trigger's `id` as `trigger`, the entry's `id` and `label`, and `recordType` when it has one. The token's range in the message's text covers the entry's raw `text`. Its pill (`data-kind="trigger"`, `data-trigger` the trigger's id) shows the trigger's icon (`ui-message-composer__pill-icon`) and the label, and stays atomic. Copying and sending use the raw text.

A stored or controlled message reads a `trigger` token back with the raw text its range covers. The list draws an entry's icon and description (UIC-COMPLETION-LIST-1.1). `mentions`, `commands`, record references and the plain composer's `completions` are unchanged.

Implementation: `src/components/message-composer/rich/composer-triggers.ts`, `src/components/message-composer/rich/use-rich-completions.ts`, `src/components/message-composer/rich/rich-content.tsx`, `src/components/message-composer/rich/composer-pill.tsx`, `src/components/message-composer/rich/composer-schema.ts`, `src/components/message-composer/rich/composer-markdown.ts`, `src/components/message-composer/composer-message.ts`
Verification: `src/components/message-composer/rich/composer-triggers.test.tsx`, `e2e/message-composer-ranges.spec.ts`

### UIC-MESSAGE-COMPOSER-4.14 - Field focus on mount

`RichMessageField` with `autoFocus` shall focus its editable once, as soon as the editor's view exists, even when the view mounts its editable after the field's own mount effects (a field opened on demand, or inside a host that renders it a render late). Without `autoFocus` it leaves focus where it is, and a rich composer or field focused before its view exists, as the first field of a dialog is, keeps that focus.

Implementation: `src/components/message-composer/rich/rich-message-composer.tsx`, `src/components/message-composer/rich/rich-content.tsx`, `src/components/rich-text-editor/use-early-focus.ts`
Verification: `src/components/message-composer/rich/rich-message-field.test.tsx`, `e2e/comment-composer.spec.ts`, `e2e/message-composer-handle.spec.ts`

### UIC-MESSAGE-COMPOSER-4.15 - Images in the field

A token of kind `image` shall stand for an image written in the text, its `id` the image's source and its `label` its alt text, its raw text kept as written. `RichMessageField` draws it as an atomic inline node (`ui-message-composer__image`) that the reader can select and drag, through the `renderImage` its host component gives, else as its raw text. The drawing gets the image's token, whether it stands on a line of images and spaces only, whether the editor selects it, and ways to write it again or remove it, each one undo step; the editor engine stays inside this mode (UIC-RICH-TEXT-EDITOR-1.2). The editor handle's `addImages` puts images on a line of their own at the caret, or at a place in the text where a drop let go; Backspace and Delete remove it whole as they remove a pill. Presses and keys on the drawing's own buttons and fields are theirs. Pasted and dropped files go to the field's host component when it takes them, before text. Only the comment composer makes image tokens today ([UIC-COMMENT-COMPOSER-3](COMMENT-COMPOSER.md#uic-comment-composer-3---images)).

Implementation: `src/components/message-composer/rich/composer-schema.ts`, `src/components/message-composer/rich/composer-pill.tsx`, `src/components/message-composer/rich/composer-images.ts`, `src/components/message-composer/rich/rich-content.tsx`, `src/components/message-composer/rich/composer-field.ts`, `src/components/message-composer/rich/composer-markdown.ts`, `src/components/message-composer/composer-message.ts`
Verification: `src/components/comment-composer/rich/comment-composer-images.test.tsx`

### UIC-MESSAGE-COMPOSER-4.16 - Triggers that insert references

A host trigger ([UIC-MESSAGE-COMPOSER-4.13](#uic-message-composer-413---host-triggers)) with `insertsReferences` shall insert its chosen entry as a record reference ([UIC-MESSAGE-COMPOSER-4.9](#uic-message-composer-49---record-references)) instead of a `trigger` token: `kind` `reference`, the entry's `id`, its raw `text` (the trigger character and the label by default) as `label`, and `recordType` when it has one, over the same range in the message's text. Its pill is a reference chip that `getReference` resolves, and a transcript that resolves references ([UIC-CHAT-3.10](CHAT.md#uic-chat-310---record-references)) resolves the sent token. The token carries no `trigger`. Without `insertsReferences` the entry stays a `trigger` token.

Implementation: `src/components/message-composer/rich/composer-triggers.ts`, `src/components/message-composer/rich/rich-vocabularies.ts`
Verification: `src/components/message-composer/rich/composer-triggers.test.tsx`, `src/components/chat/chat-composer.test.tsx`

### UIC-MESSAGE-COMPOSER-4.17 - Web addresses

With `webLinks`, each web address in pasted text that `onPaste` leaves plain (UIC-MESSAGE-COMPOSER-4.12) shall become a record reference pill whose `id` and `label` are the address as written, by the address rules of [UIC-MARKDOWN-1.15](MARKDOWN.md#uic-markdown-115---written-web-addresses); the text stays as pasted. Typed addresses stay text, to be edited letter by letter, and become such references in the message `onSubmit` and `onSubmitNow` receive: not in code, a link, an autolink or a tag of its Markdown, nor under a token already there. A reference whose `id` and `label` are one web address shows, unless `getReference` answers for it, as a chip with a globe before the address that opens it in a new tab. Nothing is opened or fetched. Without `webLinks` (the default) addresses stay text.

Implementation: `src/components/message-composer/composer-web-links.ts`, `src/components/message-composer/rich/composer-links.tsx`, `src/components/message-composer/rich/rich-editor.tsx`
Verification: `src/components/message-composer/composer-web-links.test.ts`, `src/components/message-composer/rich/rich-message-composer.test.tsx`

### UIC-MESSAGE-COMPOSER-4.18 - Opening a link of the draft

A press in the text box edits, so with `webLinks` a button after the start controls (`ui-message-composer__draft-links`) shall open the draft's web address in a new tab, named and tipped "Open link in draft" (the provider string `openDraftLink`), or, with several, list them in a menu, "Open a link in draft" (`openDraftLinks`), each address once, in order. `onOpenLink(address)` hears the one opened. Without an address there is no button.

Implementation: `src/components/message-composer/rich/composer-links.tsx`
Verification: `src/components/message-composer/composer-web-links.test.ts`, `src/components/message-composer/rich/rich-message-composer.test.tsx`

## UIC-MESSAGE-COMPOSER-5 - Menu

### UIC-MESSAGE-COMPOSER-5.1 - Menu button

`MessageComposerMenuButton` (`sections`, `filterable?`), placed among either composer's controls, shall render a "+" button (`ui-message-composer__menu-button`, a `Button` with the `plus` glyph named by the provider string `composerMenu`). It is a menu button ([UIC-MENU-4.1](MENU.md#uic-menu-41---menu-trigger)) that opens the menu (`ui-message-composer__menu`, a [Menu](MENU.md) in a `MenuPopover`) above the composer, against its root and aligned with its start, as its completion list opens ([UIC-MESSAGE-COMPOSER-1.6](#uic-message-composer-16---completions)), or below it when there is no room above; Escape or a press outside closes it and focus returns to the button. Each of `sections` (`{ id, title, items }`) is a group under its `title` heading, holding its items in order, and the menu scrolls when it is taller than its room, inside a popover (`ui-message-composer__menu-popover`, also `ui-menu-popover`) that holds the search field of a filterable menu and stays put, so only the list of items scrolls. The button is disabled with the composer, and the composer becoming disabled closes its open menu. Section and item ids are unique within the menu.

Implementation: `src/components/message-composer/composer-menu.tsx`, `src/components/message-composer/composer-controls.ts`, `src/core/glyphs.tsx`, `src/core/strings/composer.ts`, `labs/reference/message-composer.css`
Verification: `src/components/message-composer/composer-menu.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-5.2 - Items

Each item (`{ id, label, description?, icon?, shortcut?, isDisabled?, disabledReason?, isSelected?, onSelectedChange?, items?, onAction? }`) shall draw as a menu item ([UIC-MENU-2.1](MENU.md#uic-menu-21---anatomy)): its `icon` (an imported icon component or rendered element), its `label`, its `description` as a note after the label, and its `shortcut` as a hint for a key the host handles itself, its accessible name holding them all. An item with `items` opens a submenu of those items ([UIC-MENU-4.5](MENU.md#uic-menu-45---submenus)), also `ui-message-composer__menu`. With `isDisabled`, an item stays listed and reachable by the arrow keys but refuses activation ([UIC-MENU-2.6](MENU.md#uic-menu-26---focusable-disabled-items)), and shows `disabledReason`, when given, in place of its description, so a reader hears or sees why it is unavailable.

Implementation: `src/components/message-composer/composer-menu.tsx`
Verification: `src/components/message-composer/composer-menu.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-5.3 - Actions

Choosing an item shall call its `onAction` with the composer's helpers, then close the menu with every open submenu. `insertText(text)` inserts the text at the caret in place of the selection. `insertPill({ kind, id, label, recordType? })` inserts a mention, command or record reference followed by a space: in the rich composer as a pill ([UIC-MESSAGE-COMPOSER-4.3](#uic-message-composer-43---pills), [UIC-MESSAGE-COMPOSER-4.9](#uic-message-composer-49---record-references)), sent as a token, and in a code block or the plain composer as its text (`@label`, `/label`, `label`). After either, once the menu has closed and given focus back to its button, focus returns to the input with the caret after the insertion, even if the closing frame is delayed. A newer pointer or keyboard action or focus moving to another control cancels that return. `attachFiles()` opens the system file chooser for several files and hands the chosen files to `onAttach` ([UIC-MESSAGE-COMPOSER-3.2](#uic-message-composer-32---attaching-files)). `focusInput()` moves focus to the input once the menu has closed.

Implementation: `src/components/message-composer/composer-menu.tsx`, `src/components/message-composer/use-message-composer.ts`, `src/components/message-composer/rich/rich-message-composer.tsx`, `src/components/message-composer/rich/rich-content.tsx`, `src/components/message-composer/rich/composer-commands.ts`, `src/utils/use-file-drop.ts`
Verification: `src/utils/use-focus-handback.test.tsx`, `src/components/message-composer/composer-menu.test.tsx`, `src/components/message-composer/rich/rich-message-composer.test.tsx`, `src/components/message-composer/rich/composer-pill.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-5.4 - Toggles

An item with `isSelected` (true or false) shall be a toggle the host controls, such as a plan mode: a check item ([UIC-MENU-2.7](MENU.md#uic-menu-27---check-items), `menuitemcheckbox` with `aria-checked`) among the other items. Choosing it calls `onSelectedChange` with the new state, then `onAction`, and keeps the menu open, so the reader can flip several.

Implementation: `src/components/message-composer/composer-menu.tsx`
Verification: `src/components/message-composer/composer-menu.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-5.5 - Search

With `isFilterable` (off by default), the menu shall lead with a search field ([UIC-MENU-5.1](MENU.md#uic-menu-51---filterable-menu)), focused when the menu opens, that keeps the items whose label or description contains the typed text, ignoring case and accents, and hides the sections it leaves empty; while nothing matches it shows the provider's `noResults` string.

Implementation: `src/components/message-composer/composer-menu.tsx`
Verification: `src/components/message-composer/composer-menu.test.tsx`, `e2e/message-composer.spec.ts`

### UIC-MESSAGE-COMPOSER-5.6 - The composer's own sections

`menuSections` shall add sections to every "+" menu button among the composer's controls, after the button's own `sections`, such as the sending options a chat offers. When `menuSections` holds a section and no `MessageComposerMenuButton` is among the controls, the composer adds a "+" button of its own, holding only those sections, first in the start group of its row.

Implementation: `src/components/message-composer/composer-menu.tsx`, `src/components/message-composer/composer-frame.tsx`, `src/components/message-composer/composer-controls.ts`
Verification: `src/components/message-composer/composer-menu.test.tsx`

## UIC-MESSAGE-COMPOSER-6 - Controls

### UIC-MESSAGE-COMPOSER-6.1 - Entry point

`MessageComposerMenuButton`, `MessageComposerAttachButton`, `MessageComposerEmojiButton`, `MessageComposerSendButton`, `MessageComposerSelect`, `MessageComposerToggle`, `useMessageComposerControls` and their types shall be exported from the package root and from `@flamboyantengineer/ui-components/message-composer`, and serve both composers, plain and rich. Each takes the caller's `className`, `id` and `data-*` attributes on its button.

Implementation: `src/components/message-composer/index.ts`, `src/index.ts`
Verification: `src/components/message-composer/composer-controls.test.tsx`

### UIC-MESSAGE-COMPOSER-6.2 - Placing controls

`startControls` and `endControls` shall take any nodes, so a host places any number of controls in any order at the start or the end of the row: the built-in ones of this spec, a [Chat Model Picker](CHAT.md) or its own. Both groups render, empty or not, so a stylesheet can push the end group to the end of the row. The "+", attach, emoji and send buttons act on the composer around them: placed outside a composer's controls they throw an `Error` naming themselves.

Implementation: `src/components/message-composer/composer-frame.tsx`, `src/components/message-composer/composer-controls.ts`
Verification: `src/components/message-composer/composer-controls.test.tsx`

### UIC-MESSAGE-COMPOSER-6.3 - Send button

The row shall end with the send button (Cancel before it while editing, [UIC-MESSAGE-COMPOSER-3.3](#uic-message-composer-33---edit-mode)) unless the host places `MessageComposerSendButton` among either group's controls: the button then renders there, Cancel before it, and the composer adds none of its own. It behaves as UIC-MESSAGE-COMPOSER-1.2, 1.3, 3.8 and 3.9 say wherever it sits.

Implementation: `src/components/message-composer/composer-frame.tsx`, `src/components/message-composer/composer-tools.tsx`, `src/components/message-composer/composer-controls.ts`
Verification: `src/components/message-composer/composer-controls.test.tsx`, `e2e/message-composer-controls.spec.ts`

### UIC-MESSAGE-COMPOSER-6.4 - Compact row

The composer shall be compact while its row cannot hold its controls: it becomes compact when the row's content is wider than the row, and stays compact until the row is again as wide as the content was then, so dropping labels cannot undo itself, or until its controls say something else (a shorter choice, a control that left, another font size) or a box around a composer as wide as its own content gains room, or fonts finish loading: the row is then measured once with its labels before the browser paints, and shows them when they fit. The row and both groups are measured as they resize. While compact, the root publishes `data-compact`, and the select, the toggle and the model picker show their icon alone as an icon-only button named and hinted by their label, so every control keeps an icon to show. A control without an icon to show (a toggle with no `icon`, a select whose current option has none) keeps its visible label while compact rather than becoming an empty button. A control keeps its element and focus as the composer turns compact and back. The reference stylesheet keeps the row on one line while it is not compact, so the overflow can be measured, and lets it wrap while it is.

Implementation: `src/components/message-composer/composer-compact-row.ts`, `src/components/message-composer/composer-controls.ts`, `src/components/message-composer/composer-frame.tsx`, `src/utils/use-label-fold.ts`, `src/utils/use-room-growth.ts`, `labs/reference/message-composer.css`
Verification: `src/components/message-composer/composer-controls.test.tsx`, `src/utils/use-room-growth.test.tsx`, `e2e/message-composer-controls.spec.ts`

### UIC-MESSAGE-COMPOSER-6.5 - A host's own controls

`useMessageComposerControls()` shall return `{ isCompact, isDisabled }` for the composer around the calling control, so a host's own control drops its label while the row is compact and refuses interaction while the composer is disabled; outside a composer both are false.

Implementation: `src/components/message-composer/composer-controls.ts`
Verification: `src/components/message-composer/composer-controls.test.tsx`, `e2e/message-composer-controls.spec.ts`

### UIC-MESSAGE-COMPOSER-6.6 - Render cost

Typing shall render no control in the row again until what the controls read changes: whether the composer is compact, disabled, editing or pending, whether it has something to send, the chord that sends, and whether the host passes `onAttach`, `onCancel` and `onStop`. The composer's actions and the host's callbacks the controls call keep their identity and call the latest render's. The row is measured once at mount and then as it or either group resizes, never on a keystroke, and the rich composer sets its input's row limits when `minRows` or `maxRows` change or the input resizes.

Implementation: `src/components/message-composer/composer-controls.ts`, `src/components/message-composer/composer-frame.tsx`, `src/components/message-composer/rich/rich-content.tsx`
Verification: `src/components/message-composer/composer-render-cost.test.tsx`, `e2e/message-composer-controls.spec.ts`

## UIC-MESSAGE-COMPOSER-7 - Select

### UIC-MESSAGE-COMPOSER-7.1 - Trigger

`MessageComposerSelect` shall render a small `ghost` [Button](BUTTON.md) (`ui-message-composer__select`) showing the current option's `icon`, its `label` and a `chevron-down` glyph, named by the provider string `composerSelectTrigger` from the select's `label` and the option's ("Approval: Ask first"); while the composer is compact, the icon alone ([UIC-MESSAGE-COMPOSER-6.4](#uic-message-composer-64---compact-row)). It reports its menu in `aria-haspopup` and `aria-expanded`, and is disabled with `isDisabled` or with the composer; becoming disabled closes its open menu, whose options then choose nothing, and enabled again it leaves the menu closed. Without options it renders nothing.

Implementation: `src/components/message-composer/composer-select.tsx`, `src/core/strings/composer.ts`
Verification: `src/components/message-composer/composer-select.test.tsx`, `e2e/message-composer-controls.spec.ts`

### UIC-MESSAGE-COMPOSER-7.2 - Menu

Pressing the trigger shall open a menu (`ui-message-composer__select-menu`, also `ui-menu`) in a [Menu Popover](MENU.md#uic-menu-43---popover) above the trigger's start, flipping below when there is no room, labelled by the trigger: one single-selection item per option, in order, with its `icon`, `label` and `description`, the current one checked. An option with `isDisabled` shows its `disabledReason` in place of its description, stays reachable by the arrow keys with `aria-disabled="true"` and cannot be chosen. Choosing an option closes the menu, returning focus to the trigger.

Implementation: `src/components/message-composer/composer-select.tsx`
Verification: `src/components/message-composer/composer-select.test.tsx`, `e2e/message-composer-controls.spec.ts`

### UIC-MESSAGE-COMPOSER-7.3 - State

The choice shall follow the controlled pair convention ([UIC-COMPOSITION-5](COMPOSITION.md#uic-composition-5---controlled-state)): `value` with `onChange`, or uncontrolled from `defaultValue`. The current option is the one the value names, else the first available option, else the first. Choosing an option other than the current one calls `onChange` with its id.

Implementation: `src/components/message-composer/composer-select.tsx`
Verification: `src/components/message-composer/composer-select.test.tsx`

## UIC-MESSAGE-COMPOSER-8 - Toggle

### UIC-MESSAGE-COMPOSER-8.1 - Toggle button

`MessageComposerToggle` shall render a small `ghost` toggle [Button](BUTTON.md) (`ui-message-composer__toggle`) showing its `icon` and `label`, or its icon alone named and hinted by its label while the composer is compact. It is pressed (`aria-pressed`, `data-selected`) while the mode is on, controlled by `isSelected` with `onChange` or uncontrolled from `defaultSelected` (off by default); a press flips it and calls `onChange` with the new state. It is disabled with `isDisabled` or with the composer.

Implementation: `src/components/message-composer/composer-toggle.tsx`
Verification: `src/components/message-composer/composer-toggle.test.tsx`, `e2e/message-composer-controls.spec.ts`

## UIC-MESSAGE-COMPOSER-10 - Neutral references

### UIC-MESSAGE-COMPOSER-10.1 - Host presentation

`MessageReference` shall render a token label with optional icon, name, supporting description, link, icon links ([UIC-MESSAGE-COMPOSER-10.3](#uic-message-composer-103---icon-links)), hover preview ([UIC-MESSAGE-COMPOSER-10.2](#uic-message-composer-102---reference-preview)) and remove action. The caller's `ref`, `id` and `data-*` attributes go on its root. `MessageReferenceResolver` accepts an opaque id, label and optional host scope and returns `MessageReferencePresentation`; a host may replace the label to express its own availability policy. The composer and Chat use the same reference renderer. A literal space separates the label content from its description so copied and accessible text remains readable. Reference presentation imports no rich editor peers. A missing resolver displays the token label. The shown label and name go through [Text Match](TEXT-MATCH.md), so a search around the reference, such as Chat's ([UIC-CHAT-5.3](CHAT.md#uic-chat-53---search)), marks its terms there as in the words around it. The neutral reference stylesheet provides inline geometry, spacing and wrapping without host CSS.

Implementation: `src/components/message-composer/message-reference.tsx`, `src/components/message-composer/rich/composer-pill.tsx`, `src/components/chat/chat-text-part.tsx`, `labs/reference/message-composer.css`
Verification: `src/components/message-composer/message-reference.test.tsx`, `src/components/message-composer/rich/composer-pill.test.tsx`, `src/components/chat/chat-text-part.test.tsx`

### UIC-MESSAGE-COMPOSER-10.2 - Reference preview

A reference's `preview` shall open on hover and on keyboard focus, so pointer and keyboard users reach it alike. With `href` the link is the trigger and the preview opens in a [Hover Card](HOVER-CARD.md) (`ui-message-reference__preview`), a dialog named by the reference's label and name. Without `href` the label becomes a hover [Preview Trigger](HOVER-CARD.md) button, named by the label, whose preview opens without taking focus. Without `preview` the label is a link or plain text, and takes no focus of its own.

Implementation: `src/components/message-composer/message-reference.tsx`
Verification: `src/components/message-composer/message-reference.test.tsx`

### UIC-MESSAGE-COMPOSER-10.3 - Icon links

A reference's `links` shall draw, after its label and before its description, one icon link button (`ui-message-reference__link`, in `ui-message-reference__links`) per entry, in order: the host's glyph (`icon`, any icon source, such as its own SVG), its destination (`href`, through the provider's link renderer, in a new tab with `isExternal`) and its `label`, which names the link and shows as its tooltip. They serve a record that opens in several places, such as one link per editor that can open it. `isLabelLink={false}` keeps the label from linking to `href`, so only the icon links navigate; the label then follows UIC-MESSAGE-COMPOSER-10.2 as a reference without `href`. Without `links` the reference draws no link group. Each link takes focus in turn after the label, and in the rich composer the editor leaves presses and keys on them to the links ([UIC-MESSAGE-COMPOSER-4.9](#uic-message-composer-49---record-references)).

Implementation: `src/components/message-composer/message-reference.tsx`, `labs/reference/message-composer.css`
Verification: `src/components/message-composer/message-reference.test.tsx`

### UIC-MESSAGE-COMPOSER-10.4 - References in running text

The neutral reference stylesheet shall keep a reference in a line of text like a word: its padding and border reach into the line's leading instead of making the line taller (`margin-block: calc(-0.125em - 1px)`), and its icon link and remove buttons are as tall as the line, so lines with references, icon links included, keep the paragraph's line height, in a paragraph and in a Chat message alike.

Implementation: `labs/reference/message-composer.css`
Verification: `e2e/message-composer-references.spec.ts`

### UIC-MESSAGE-COMPOSER-10.5 - Inline references

`variant="inline"` (in `MessageReferencePresentation`) shall draw a reference without its box, marked `data-variant="inline"` (`chip`, the default, keeps it): the reference stylesheet drops its border, padding and fill, sets its label in the medium weight so it stands out from the words around it, and draws its icon buttons at the text's size, so it never makes its line taller.

Implementation: `src/components/message-composer/message-reference.tsx`, `labs/reference/message-composer.css`
Verification: `src/components/message-composer/message-reference.test.tsx`, `e2e/message-composer-references.spec.ts`

### UIC-MESSAGE-COMPOSER-10.6 - Links menu

`linksMenuLabel` shall put a reference's `links` in a menu instead of icon buttons: a small button after the label (`ui-message-reference__links-menu`, a [Dropdown Menu](DROPDOWN-MENU.md) trigger showing a chevron) named by that text, such as "Open in…" or "View in…", opens a menu of the same name whose items show each link's glyph and label and navigate to its `href` through the provider's navigation; a link with `isExternal` opens in a new tab and says so in its item's name ([UIC-MENU-2.10](MENU.md#uic-menu-210---external-links)). A secondary click, long touch, Shift+F10 or the Context Menu key on the reference opens the same menu as its [Context Menu](CONTEXT-MENU.md). Without `links` there is no menu.

Implementation: `src/components/message-composer/message-reference.tsx`, `labs/reference/message-composer.css`
Verification: `src/components/message-composer/message-reference.test.tsx`, `e2e/message-composer-references.spec.ts`

### UIC-MESSAGE-COMPOSER-10.7 - Link references

`variant="link"` (in `MessageReferencePresentation`, so a standalone reference, a Chat message in Markdown or plain text and the composer take it alike) shall draw a reference as an ordinary hyperlink in its text: its label and name are a [Link](LINK.md) in running text, in the theme's link style, and the reference draws no box, fill, border, chevron, icon, icon link or remove button, and reserves no room for one, so it wraps across lines, sits on the baseline and selects and copies like the words around it. With `links`, the link is marked `aria-haspopup="menu"` (and `aria-expanded` while open) and opens the menu of UIC-MESSAGE-COMPOSER-10.6 (the same items, glyphs, labels and destinations, named by `linksMenuLabel`, or by the reference's text without one): a primary click opens it at the pointer, Enter opens it below the link with focus on its first item, and a secondary click, long touch, Shift+F10 or the Context Menu key anywhere on the reference's text opens the same menu; Escape returns focus to the link. A drag that starts on the link selects its text (the link leaves the focus order while a mouse or pen press is down, since a press on a focusable element starts no selection in Chromium), and a press that ends a drag across the text, or leaves some of it selected, opens nothing; a click that opens the menu focuses the link first. Without `links` the label is an ordinary link to `href` (when `isLabelLink` allows), or plain text. A link reference shows no hover preview. `chip` and `inline` keep their behaviour.

Implementation: `src/components/message-composer/message-reference.tsx`, `src/components/message-composer/message-reference-link.tsx`, `labs/reference/message-composer.css`
Verification: `src/components/message-composer/message-reference-link.test.tsx`, `e2e/message-composer-references.spec.ts`

## Hooks

| Hook                                | Kind      | Values / Meaning                             |
| ----------------------------------- | --------- | -------------------------------------------- |
| `ui-message-composer`               | root      |                                              | The composer's frame.                                                        |
| `ui-message-composer__banner`       | slot      |                                              | The line above everything else: the message replied to or edited.            |
| `ui-message-composer__attachments`  | slot      |                                              | The attachments above the text.                                              |
| `ui-message-composer__input`        | slot      |                                              | The text area, or the rich composer's editable text box.                     |
| `ui-message-composer__placeholder`  | slot      |                                              | Rich: the empty text box's first line, which shows the placeholder.          |
| `ui-message-composer__pill`         | slot      |                                              | Rich: a mention, command, record reference or host token in the text.        |
| `ui-message-composer__pill-icon`    | slot      |                                              | Rich: a host token's icon, before its label (also `ui-icon`).                |
| `ui-message-composer__image`        | slot      |                                              | Rich field: an image in the text, as the host draws it.                      |
| `ui-message-composer__code-block`   | slot      |                                              | Rich: a code block (`pre`).                                                  |
| `ui-message-composer__footer`       | slot      |                                              | The row of controls below the text.                                          |
| `ui-message-composer__start`        | slot      |                                              | The controls at the start of the row.                                        |
| `ui-message-composer__end`          | slot      |                                              | The controls at the end of the row, then the send button.                    |
| `ui-message-composer__draft-links`  | slot      |                                              | The button that opens the draft's web addresses (UIC-MESSAGE-COMPOSER-4.18). |
| `ui-message-composer__menu-button`  | slot      |                                              | The "+" button that opens the menu (also `ui-button`).                       |
| `ui-message-composer__menu-popover` | slot      |                                              | The popover of the menu and of its submenus (also `ui-menu-popover`).        |
| `ui-message-composer__menu`         | slot      |                                              | The menu the "+" button opens and its submenus (also `ui-menu`).             |
| `ui-message-composer__attach`       | slot      |                                              | The attach button (also `ui-button`).                                        |
| `ui-message-composer__emoji`        | slot      |                                              | The emoji button (also `ui-button`).                                         |
| `ui-message-composer__select`       | slot      |                                              | A select's trigger (also `ui-button`).                                       |
| `ui-message-composer__select-menu`  | slot      |                                              | The menu a select opens (also `ui-menu`).                                    |
| `ui-message-composer__toggle`       | slot      |                                              | A toggle (also `ui-button`).                                                 |
| `ui-message-composer__cancel`       | slot      |                                              | The Cancel button of edit mode (also `ui-button`).                           |
| `ui-message-composer__action`       | slot      |                                              | The send, stop or save button (also `ui-button`).                            |
| `ui-message-composer__completions`  | slot      |                                              | The completion list's popover (also `ui-completion-list`).                   |
| `data-pending`                      | state     | `true`                                       | On the root: a reply is on its way.                                          |
| `data-editing`                      | state     | `true`                                       | On the root: the composer edits a message.                                   |
| `data-drop-target`                  | state     | `true`                                       | On the root: a drag carrying files is over the composer.                     |
| `data-submitting`                   | state     | `true`                                       | On the root: a sent message waits for the host to accept it.                 |
| `data-compact`                      | state     | `true`                                       | On the root: the row is too narrow, controls show their icon alone.          |
| `data-disabled`                     | state     | `true`                                       | On the root, and on the input (React Aria): disabled.                        |
| `data-focused`                      | state     | `true`                                       | On the input: focused (React Aria).                                          |
| `data-focus-visible`                | state     | `true`                                       | On the input: focused from the keyboard (React Aria).                        |
| `data-hovered`                      | state     | `true`                                       | On the input: under the pointer (React Aria).                                |
| `data-kind`                         | attribute | `mention`, `command`, `reference`, `trigger` | On a pill: what it stands for.                                               |
| `data-trigger`                      | attribute |                                              | On a `trigger` pill: the id of the host trigger it came from.                |
| `data-placeholder`                  | attribute |                                              | On the placeholder line: the placeholder text.                               |
| `ui-message-reference`              | root      | Inline reference                             |
| `ui-message-reference__content`     | slot      | Label and optional link                      |
| `ui-message-reference__links`       | slot      | Host icon links after the label              |
| `ui-message-reference__link`        | slot      | One host icon link                           |
| `ui-message-reference__links-menu`  | slot      | The button that opens the links menu         |
| `ui-message-reference__description` | slot      | Host supporting content                      |
| `ui-message-reference__remove`      | slot      | Remove action                                |
| `ui-message-reference__preview`     | slot      | Host hover preview                           |
| `data-variant`                      | attribute | `chip`, `inline`, `link`                     | On a reference: boxed, inline as words, or as a link in the text.            |
