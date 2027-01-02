# Chat

`Chat` is a whole conversation drawn from the host's messages and callbacks: an optional header with the participants, a search within the conversation and the host's controls; a [Chat Transcript](CHAT-TRANSCRIPT.md) whose messages hold their [Chat Parts](CHAT.md) and the [Chat Message Actions](CHAT.md) the host allows, a streaming reply saying what the assistant is thinking or doing; who is typing; the queue of follow-ups; and the rich [Message Composer](MESSAGE-COMPOSER.md), with an optional [Chat Model Picker](CHAT.md) among its tools. It serves assistant chats (an assistant among the participants: streaming, tool calls, approvals, questions, plans) and chats between people (one to one or in groups: delivery, replies, edits, reactions, read receipts, unread messages). It holds no conversation state of its own: the host owns the messages, or spreads a [Chat Controller](CHAT.md)'s `props` into it. `Chat` is inline; a host places it in a page, a [Drawer](DRAWER.md) or a [Popover](POPOVER.md). `ChatHeader` is the header, also usable on its own.

The conversation's model is [Chat Parts](CHAT.md)' `ChatMessageData` and `ChatParticipant`. A conversation is an assistant chat when a participant's `kind` is `assistant`, and a chat between people otherwise.

The [full Chat lab](../labs/chat.html) links to focused family examples: [activity](../labs/chat-activity.html), [controller](../labs/chat-controller.html), [conversation list](../labs/chat-list.html), [message actions](../labs/chat-message-actions.html), [model picker](../labs/chat-model-picker.html), [approval picker](../labs/chat-approval-picker.html), [message parts](../labs/chat-parts.html), [questions](../labs/chat-question.html), [sources](../labs/chat-sources.html) and [tool calls](../labs/chat-tool-call.html). They share this contract and the Chat reference partial, while keeping their example pages independently usable.

## UIC-CHAT-1 - Conversation

### UIC-CHAT-1.1 - Entry point

`Chat`, `ChatHeader` and their prop types shall be exported only from `@flamboyantengineer/ui-components/chat`, not from the package root, since the composer is the rich composer ([UIC-MESSAGE-COMPOSER-4.1](MESSAGE-COMPOSER.md#uic-message-composer-41---entry-point-and-engine)) and loads ProseMirror; the root and every other component stay free of it.

An optional `composer` takes a `ChatComposerConfig` with a required `onSend`. Omit it to show the conversation without an editor or queue. Composer settings and callbacks below belong to this object. The conversation identity, participants, message display, shared reference resolver and message actions stay on `Chat`. The `/chat/controller` entry shall export its public controller types, including `ChatControllerComposer`, `ChatControllerReaction` and `ChatSendOptions`. Both `/chat/controller` and `/chat/parts` shall export the `ChatOutgoingMessage` type.

Implementation: `src/components/chat/index.ts`, `src/index.ts`
Verification: `src/components/chat/chat.test.tsx`, `src/components/chat/chat-session.test.tsx`

### UIC-CHAT-1.2 - Layout

`Chat` shall render a `ui-chat` root holding, in order: the header ([UIC-CHAT-5.1](#uic-chat-51---header)), the search bar while open ([UIC-CHAT-5.3](#uic-chat-53---search)), the transcript (`ui-chat__transcript`), the typing indicator (`ui-chat__typing`, [UIC-CHAT-4.1](#uic-chat-41---typing)), the turns being spoken and the voice bar while the chat has `voice` ([UIC-CHAT-VOICE-4.1](CHAT-VOICE.md#uic-chat-voice-41---in-a-chat)), the queue ([UIC-CHAT-3.4](#uic-chat-34---queue-of-follow-ups)), the progress line (`ui-chat__progress`, [UIC-CHAT-3.13](#uic-chat-313---waiting-for-the-host)), the composer ([UIC-CHAT-3.1](#uic-chat-31---composer)) and the disclaimer ([UIC-CHAT-1.9](#uic-chat-19---disclaimer)). The transcript's feed is named by the caller's `aria-label` or `aria-labelledby`, else by `title`, else by the provider string `conversation`; `aria-describedby` and `aria-details` go to it too. The typing indicator sits outside the feed, which holds only messages and their separators; what the assistant is thinking or doing shows inside its reply ([UIC-CHAT-4.2](#uic-chat-42---thinking)).

Implementation: `src/components/chat/chat.tsx`
Verification: `src/components/chat/chat.test.tsx`, `e2e/chat.spec.ts`

### UIC-CHAT-1.3 - Messages and their authors

Each message shall render as a `ChatMessage` with a generated instance-unique DOM `id`, keeping its opaque message identity in `data-message-id` and its transcript child key even when its id matches a divider's usual key, with its author drawn from the participant named by `authorId`: the participant's identity and presence, without the participant's `kind`, an assistant's avatar `rounded` unless the participant names its own `shape`. The origin is `sent` for the reader's messages (`currentUserId`), `system` for a message without an author and `received` otherwise; the time is `createdAt`, read against `getNow`.

Implementation: `src/components/chat/chat-message-view.tsx`, `src/components/chat/chat-model.ts`
Verification: `src/components/chat/chat.test.tsx`, `src/components/chat/chat-model.test.ts`, `src/components/chat/chat-instance-identity.test.tsx`

### UIC-CHAT-1.4 - Message states

Each message shall show its `status`, `delivery`, `error`, `isEdited` and `isDeleted` through `ChatMessage`. A streaming reply waiting for the reader ([UIC-CHAT-13.5](CHAT.md)) shall keep its streaming status and set `isAwaitingResponse`. This clears the busy state so the reader can reach the request. The approval prompt or question is announced while waiting and the answer once on completion. With `onRetry`, a message whose status is `error` or whose delivery is `failed` offers Retry unless `canRetry(message)` returns false. Retry calls `onRetry` with the message id.

Implementation: `src/components/chat/chat-message-view.tsx`, `src/components/chat/chat-model.ts`
Verification: `src/components/chat/chat.test.tsx`, `src/components/chat/chat-model.test.ts`, `src/components/chat/chat-session.test.tsx`, `src/components/chat/chat-opening-announcements.test.tsx`

### UIC-CHAT-1.5 - Parts

Standalone tool rows shall use the same expansion store as grouped calls, keyed by conversation, message and part identity. Pending question choices, literal free text and selected step shall survive virtual unmounts through a conversation-owned ephemeral store; another conversation starts fresh even when IDs repeat. Polling and unrelated additions shall preserve these choices. Completed tool rows have no active subscription to the retained store. Mounting them publishes no changes when there is no draft to clear.

Each message's content shall be its `parts` drawn by `ChatParts` with the message's id as `messageId`, streaming while the message's status is `streaming`, and the chat's `textFormat`, `messageImages` (as `images`), `expandsActivity`, `toolRenderers`, `toolGlyphs`, `toolGroupLabels`, `onApprove`, `onDeny`, `onAlwaysAllow`, `onAnswerQuestion`, `onDismissQuestion`, `questionAnsweredMark`, `onApplyCode` and `renderPart`. The chat keeps the reader's open and closed choices of each message's parts and passes them back as `expandedParts`, so they survive the message being unmounted and mounted again, as in a virtualized history. `onAnswerQuestion` and `onDismissQuestion` may return a promise, which the question card awaits ([UIC-CHAT-32.7](CHAT.md)); without `onAnswerQuestion` question cards are read-only. When `conversationId` changes, every message's parts start afresh, so a card's drafts and unsettled request never carry over to another conversation, even where message and part ids repeat. Bound tool handlers saved by custom renderers before that switch no longer deliver responses, even after returning to the same conversation. With the controller’s response callbacks, this also holds after `resetConversation` even when the host keeps the same `conversationId` and reuses the same messages. The transcript starts over too ([UIC-CHAT-TRANSCRIPT-3.7](CHAT-TRANSCRIPT.md#uic-chat-transcript-37---messages-register-with-the-transcript)): the new conversation asks for its older messages and reports what is read on its own, and the previous one's pending reports never arrive. Changing `sessionKey` starts a fresh view even when the conversation and message ids repeat. Stored drafts remain keyed by `conversationId`. Ordinary polling keeps the session.

Event handlers use the latest callback in the same visit. A change to a rendering function (`renderPart`, `getReference`, `getNow` or a tool's `render`), the set of own tool names or their `replaces` layouts shall update the visible messages. With stable functions and immutable inputs, streaming a reply shall leave unchanged messages, the header and the composer alone. `thinkingIcon`, `feedbackReasons` and `toolGlyphs` are compared by what they hold.

Implementation: `src/components/chat/chat-message-view.tsx`, `src/components/chat/use-chat-state.ts`, `src/components/chat/use-message-context.ts`, `src/components/chat/use-retained-state.ts`, `src/components/chat/use-chat-sequence.tsx`
Verification: `src/components/chat/chat.test.tsx`, `src/components/chat/chat-message-memo.test.tsx`, `src/components/chat/chat-token-renders.test.tsx`, `e2e/chat.spec.ts`, `src/components/chat/chat-retained-inputs.test.tsx`, `e2e/chat-native.spec.ts`, `src/components/chat/chat-retained-tools.test.tsx`, `src/components/chat/chat-session.test.tsx`

### UIC-CHAT-1.6 - Days, groups and unread

The messages shall be laid out by `groupChatMessages` ([UIC-CHAT-TRANSCRIPT-6](CHAT-TRANSCRIPT.md)): a `ChatDateSeparator` (read against `getNow`) before each day, the `ChatUnreadDivider` before `firstUnreadId`, and each message's group position, one author's messages grouping while each follows the last within `groupGap` (`maxGap`, five minutes by default). Days follow the reader's time zone from the provider ([UIC-PROVIDER](PROVIDER.md)): the provider's `timeZone`, else UTC on the server and while hydrating and the device's after, so a server render and its hydration lay out the same days.

Implementation: `src/components/chat/chat.tsx`, `src/components/chat/use-chat-sequence.tsx`
Verification: `src/components/chat/chat.test.tsx`, `e2e/chat.spec.ts`, `src/components/chat/chat-server.test.tsx`

### UIC-CHAT-1.7 - Transcript behaviour

The transcript shall scroll in `scrollMode`, by default `anchor` in an assistant chat and `follow` otherwise, with `isReplying` from the composer's `isPending`, so a steer stays put while a message sent to an idle chat or a queued one going out glides to the top ([UIC-CHAT-TRANSCRIPT-1.5](CHAT-TRANSCRIPT.md#uic-chat-transcript-15---anchoring-the-readers-message)), and take `presentation`, `emptyState`, `onLoadOlder`, `hasOlder`, `isLoadingOlder`, `firstUnreadId` and `onRead` as [Chat Transcript](CHAT-TRANSCRIPT.md) does. Its history is virtualized ([UIC-CHAT-TRANSCRIPT-1.6](CHAT-TRANSCRIPT.md#uic-chat-transcript-16---virtualized-history)) unless `virtualized={false}`, so only rows in the mounted window need elements. The chat's search ([UIC-CHAT-5.3](#uic-chat-53---search)) reads the history whole, while the browser's own find reaches only the mounted messages. `virtualized={false}` keeps every message in the page, at a cost that grows with the conversation. Escape from a focused message (the transcript's second Escape) moves focus to the composer when present. `emptyState` shows only while there are no messages and is never one of them: an assistant chat's welcome composes it from stock parts, an [Empty State](EMPTY-STATE.md) whose title and description say what the assistant is for and whose `actions` are suggested first questions that send themselves through the host, or none, so the first message replaces it, nothing of it enters the history, and a new empty conversation (a [Chat Controller](CHAT.md)'s `resetConversation`) shows it again. The host writes the welcome and the questions; the disclaimer ([UIC-CHAT-1.9](#uic-chat-19---disclaimer)) stays apart from it.

With `isLoadingInitial`, the first settled history shall open without an arrival announcement. Omit it to announce the first live send in an empty conversation. A streaming update that preserves the message ids, order and grouping inputs shall reuse the grouped sequence and id index. Edits, replacements, quotes and read receipts shall always show the current data.

Implementation: `src/components/chat/chat.tsx`, `src/components/chat/use-chat-sequence.tsx`
Verification: `src/components/chat/chat.test.tsx`, `src/components/chat/chat-virtualization.test.tsx`, `src/components/chat/chat-reply-scroll.test.tsx`, `e2e/chat.spec.ts`, `e2e/chat-empty.spec.ts`, `e2e/chat-long.spec.ts`, `labs/src/chat-native-samples.test.tsx`, `src/components/chat/chat-opening-announcements.test.tsx`

### UIC-CHAT-1.8 - Message display

`showAvatars={false}` and `showAuthorNames={false}` shall hide every message's avatar and author's name, both defaulting to `true`, and `timePlacement` shall place every message's time under it in its footer (`footer`, the default), whose line the reference stylesheet keeps and fills with the time and the message's actions while it is hovered or holds focus, so showing it moves nothing, in its header (`header`), in a tooltip while it is hovered or holds focus (`tooltip`), or nowhere (`none`) ([UIC-CHAT-TRANSCRIPT-2.13](CHAT-TRANSCRIPT.md#uic-chat-transcript-213---avatar-name-time-and-background)); `activityTimePlacement`, with the same choices and defaulting to `timePlacement`, shall place instead the time of a message without written text: one with no text part holding more than spaces, unless deleted, such as tool calls, reasoning, plans, sources, files or custom parts alone or together, or a streaming reply with nothing written yet, so a chat can show its written messages' times and leave out its activity's. A time shows only on the last message of a group (UIC-CHAT-1.6): one author's messages, each sent within `groupGap` milliseconds (five minutes by default) of the one before, so another author's message or a longer pause ends it; the earlier messages of a group show no time anywhere, and their names keep it. `showsEveryTime` (default `false`) shows every message's time again. A written message with sources keeps its one time; sources have no time of their own. `collapseFooterTime` (default `false`) shall pass to every message, so a time alone in a footer takes no room until it shows. `streamingCaret` (default `false`) shall show the caret after a streaming reply ([UIC-CHAT-TRANSCRIPT-2.13](CHAT-TRANSCRIPT.md#uic-chat-transcript-213---avatar-name-time-and-background)) only while text streams in: its latest part is text with more than spaces, it has no status text, and no thinking or writing line shows; a reply that is thinking, running tools or other activity, a completed or cancelled reply and the reader's own messages show none. Without it no message shows a caret, while every streaming reply stays busy and keeps its thinking line, Stop and announcements. Each message's name keeps its author and time. The date separators between days stay. `sentVariant` shall be the variant of the reader's messages and `receivedVariant` that of everyone else's, an assistant's included, each `bubble` (the default) or `plain`; a notice keeps the default. `sentWidth` shall be how wide the reader's messages grow and `receivedWidth` how wide everyone else's do, an assistant's included, passed to each message as its `width` ([UIC-CHAT-TRANSCRIPT-2.13](CHAT-TRANSCRIPT.md#uic-chat-transcript-213---avatar-name-time-and-background)): `inset` keeps the margin on the side away from the author (the start for the reader's messages, the end for everyone else's), `full` takes the transcript's whole width; each defaults to the message's own default (`full` for a plain received message, else `inset`), and a notice keeps the default. `receivedVariant="plain"` with avatars and names hidden and times in the footer draws an assistant chat as a column of replies on the page with the reader's messages in bubbles.

Implementation: `src/components/chat/chat-message-display.ts`, `src/components/chat/chat-message-view.tsx`, `src/components/chat/chat.tsx`
Verification: `src/components/chat/chat-message-display.test.tsx`, `src/components/chat/chat-preset.test.tsx`, `e2e/chat-display.spec.ts`

### UIC-CHAT-1.9 - Disclaimer

With a non-empty `disclaimer`, `Chat` shall draw it last, in `ui-chat__disclaimer`, below the composer and outside both the scrolling transcript and the composer's frame, so it stays in view in an empty conversation and while a reply streams, and never takes room from the composer's controls. The caller writes and translates it, as in an assistant chat's "AI can make mistakes. Check important information."; the library adds no wording of its own, so a chat between people shows none unless its host asks. It is ordinary content: not a live region, so a streaming reply never announces it again. Without a disclaimer (omitted, `null`, `false` or empty text) nothing is drawn. The reference sheet sets it in small muted text, centred, wrapping within a narrow panel.

Implementation: `src/components/chat/chat.tsx`, `src/components/chat/chat-hooks.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat.test.tsx`

### UIC-CHAT-1.10 - Embedded reference layout

The reference styles shall let Chat fill a bounded flex-column LoadingRegion, constrain long titles while preserving actions, align plain received content to the logical start, center Jump to latest and keep end controls at the trailing edge, including RTL and wrapping. Every scrollbar inside the chat (the transcript's, docked or not, and those of code blocks, tables and the composer) is a transparent track carrying a 5 pixel thumb where the browser supports custom scrollbar dimensions, with the native thin scrollbar elsewhere, and 2 pixels between the scrollbar and the message list's inline-end border. The host supplies a bounded height and flex sizing/minimums for its own ancestor panels; page placement, sidebars and breakpoints belong to the host. The queue shall sit on the composer's top edge as a box a little narrower than the composer, with only its top corners rounded, without file-change summaries or unrelated host actions.

In a [Dock Panel](DOCK-PANEL.md) pane the bundled stylesheets shall place the transcript flush against the pane at its block start, with 2 pixels between the scrollbar and the pane's inline end. Messages have a 10 pixel inset on each inline side, including 10 pixels of space before the scrollbar. The composer has 5 pixels of margin on each inline side and 10 pixels at block end.

Implementation: `labs/reference/chat.css`, `labs/shadcn/chat.css`, `labs/reference/chat-transcript.css`, `labs/reference/message-composer.css`, `labs/reference/loading-overlay.css`
Verification: `e2e/chat-native.spec.ts`, `e2e/chat-dock-panel.spec.ts`

### UIC-CHAT-1.11 - Presets

`preset` shall pick one of two ready-made kinds of chat; without it every option is the host's, as above. `standard` is a chat where two or more people talk, with or without assistants among them: it is not an assistant chat (scrolling `follow`, emoji in the composer, reactions and edits as between people, UIC-CHAT-1.7, UIC-CHAT-3) even with an assistant participant, and it leaves out everything that drives an assistant whatever the host passes: Stop and the pending state (`isPending`, `onStop`), the queue and steering (`queue`, `onQueueChange`, `onSendNow`, `onSteer`, `showSendOptions`), feedback (`onFeedback`), approvals and questions (`onApprove`, `onDeny`, `onAlwaysAllow`, `onAnswerQuestion`, `onDismissQuestion`), `onApplyCode`, `toolRenderers`, `toolGlyphs`, `toolGroupLabels` and the streaming caret, keeps every message inset (`sentWidth` and `receivedWidth` default to `inset`), and draws no `reasoning`, `tool-call`, `question`, `plan` or `compaction` part, a message keeping its other parts; a message with no other part is left out, unless it streams, failed, was deleted, has reactions or shows a status text. A host's own controls (`composerStartControls`, `composerEndControls`, `headerActions`), such as a model picker, stay the host's to leave out. `assistant` is a reader talking with an assistant: an assistant chat (UIC-CHAT-1.7) even without an assistant participant, its messages and header without avatars or author names (`showAvatars`, `showAuthorNames` and `showHeaderIdentity` default to `false`, so a header shows only a title the host gives and its buttons), the reader's messages inset in bubbles and everyone else's plain and full width (`sentWidth` defaults to `inset`, `receivedVariant` to `plain`, `receivedWidth` to `full`; `sentVariant` keeps its `bubble` default), and its thinking summed up: a Thinking… line until the reply shows content, then its reasoning and groups of steps closed, labelled by what they do (`thinkingUntil` defaults to `content`, `expandsActivity` to `false`), a running group showing its running call's animated glyph (UIC-CHAT-29.2) and the labels the host gives with `toolGroupLabels` ([UIC-CHAT-29.5](#uic-chat-295---host-labels)); each message keeps its author in its accessible name. Its composer's "+" menu lists the commands and the sending options (`showCommandMenu` and `showSendOptions` default to `true`), and it draws the model picker the host describes with `modelPicker`, in the `submenus` menu style ([UIC-CHAT-23.5](#uic-chat-235---submenus-style)) unless the host sets `menuStyle`. A standard chat leaves out the command menu, the sending options and the model picker. Both keep the default styling otherwise, and an option the host sets wins over a preset's default.

Implementation: `src/components/chat/chat-preset.ts`, `src/components/chat/chat.tsx`
Verification: `src/components/chat/chat-preset.test.tsx`, `e2e/chat.spec.ts`

### UIC-CHAT-1.12 - Transcript overlay

`Chat` shall pass `transcriptOverlay` and `isTranscriptInert` through to [Chat Transcript](CHAT-TRANSCRIPT.md#uic-chat-transcript-18---transcript-overlay). The header, search and composer remain available. When search closes while the transcript is inert, focus returns to the search button.

Implementation: `src/components/chat/chat.tsx`, `src/components/chat/chat-search.tsx`
Verification: `src/components/chat/chat.test.tsx`, `src/components/chat/chat-search.test.tsx`, `e2e/chat.spec.ts`

### UIC-CHAT-1.13 - Updates

`showUpdates={false}` shall leave out the assistant's updates between its steps, the text parts with `isUpdate` that `update-delta` streams ([UIC-CHAT-11.9](#uic-chat-119---updates)), which show by default as any text. The chat then reads each message without them: it draws none, Copy, quotes and the search skip them, the thinking line and the streaming caret go by the latest part that shows, and the reasoning and tool calls around an update fold into one group of steps ([UIC-CHAT-29](#uic-chat-29---steps)). Under the `standard` preset a message that holds only an assistant's work besides its updates is left out (UIC-CHAT-1.11). The host's `messages` keep the updates, so `showUpdates` back on shows them again in their place.

Implementation: `src/components/chat/chat-preset.ts`, `src/components/chat/chat.tsx`
Verification: `src/components/chat/chat-updates.test.tsx`, `e2e/chat-updates.spec.ts`

### UIC-CHAT-1.14 - Links and typed line breaks

`Chat` shall pass `webLinks` and `linkSchemes` to every message's parts ([UIC-CHAT-26.8](#uic-chat-268---links-and-line-breaks)), and `webLinks` to its composer (UIC-MESSAGE-COMPOSER-4.17 and 4.18): a web address the reader sends is a chip in their message, and the draft's addresses open from the composer's button. With `writtenLineBreaks` it shall draw people's messages with the line breaks they typed, also where their text is Markdown (UIC-MARKDOWN-1.17): the reader's messages, and those of every participant whose `kind` is `person`. An assistant's replies keep Markdown's line rules. All three are off by default.

Implementation: `src/components/chat/use-message-context.ts`, `src/components/chat/chat-message-view.tsx`, `src/components/chat/conversation-composer.tsx`, `src/components/chat/chat-composer.tsx`
Verification: `src/components/chat/chat-links.test.tsx`

## UIC-CHAT-2 - Message commands

### UIC-CHAT-2.1 - Commands offered

Reply and Edit require an enabled `composer`. Removing the composer ends any active reply or edit.

Each message shall offer, through `ChatMessageActionsMenu` (an action bar and a context menu), only enabled commands, and none on a deleted message or a notice: Copy (`allowsCopy`, on messages with text) and the ratings (`onFeedback`, on an assistant's messages) once the message's status is `complete`; in chats between people, Reply (`allowsReply`) and React (`onReact`) on every message, and Edit (`onEdit`, on the reader's messages that have text) and Delete (`onDelete`) on the reader's own messages; and in an assistant chat, Reply (`allowsReply`) on every message that has text once its status is `complete`, the reader's and the assistant's alike, so the reader can quote an answer in a follow-up. An assistant chat never offers React, Edit or Delete. A host names Reply as it likes, for example Quote, through the provider strings `reply`, `chatReplyingTo` and `chatCancelReply`. `messageMenuIcons` sets the icons of every message's menu commands, as `ChatMessageActionsMenu`'s `menuIcons` ([UIC-CHAT-21.1](CHAT.md#uic-chat-211---menu)); a map written inline keeps the messages, as `feedbackReasons` does.

Implementation: `src/components/chat/chat-commands.ts`, `src/components/chat/chat-message-view.tsx`, `src/components/chat/use-message-context.ts`
Verification: `src/components/chat/chat-edit-target.test.tsx`, `src/components/chat/chat-commands.test.ts`, `src/components/chat/chat.test.tsx`

### UIC-CHAT-2.2 - Copy and feedback

`allowsCopy` shall enable Copy without requiring a callback. When omitted, it defaults to whether `onCopy` is present. An explicit `false` hides Copy in both the bar and menu. Copy shall put the message's text on the clipboard, its text parts then its code, one block each, and call the optional `onCopy` with the message's id once it is there, only in the visit that initiated the copy. The ratings show the message's `feedback`, offer the chat's `feedbackReasons`, and call `onFeedback` with the message's id and the reader's feedback. A controlled `feedback` of `null` clears the rating. Omit the field to keep local rating state.

Implementation: `src/components/chat/chat-commands.ts`, `src/components/chat/chat-model.ts`, `src/components/chat/use-message-context.ts`
Verification: `src/components/chat/chat-commands.test.ts`, `src/components/chat/chat.test.tsx`, `src/components/chat/chat-instance-identity.test.tsx`, `src/components/chat/chat-session.test.tsx`

### UIC-CHAT-2.3 - Reactions

A message's `reactions` (`ChatReaction` values) shall show in a [Reaction Bar](REACTION-BAR.md), in every chat, whoever reacted: the reader, other people or an assistant. A reaction names who reacted as participants (`participantIds`), by name (`people`, a `ReactionEntry`'s field), or both: each chip is named by the participants' names first, then `people` ([UIC-REACTION-BAR-1.2](REACTION-BAR.md#uic-reaction-bar-12---who-reacted)), such as `👍 1, reacted by Trip planner`, and counts them both when `count` is missing; a participant missing from `participants` still counts. When participant ids are supplied, membership of `currentUserId` alone determines the pressed state. Only a summary without ids may supply `isReacted`. In a chat between people with `onReact`, toggling a chip and choosing an emoji through React call `onReact` with the message's id, the emoji and whether the reader now reacts with it; in an assistant chat the reactions are read-only.

`customEmoji`, `recentEmoji`, `onRecentEmojiChange` and `loadEmoji` shall reach every message's reactions and its React command, as they reach a [Reaction Bar](REACTION-BAR.md) and `ChatMessageActions`: a reaction stored as a custom emoji's `:shortcode:` draws as its image, named by its label, and the add-reaction picker and the React command's picker offer the host's custom emoji, its recent emoji and its emoji list. The lists are compared by what they hold, so lists written inline keep the messages.

`setChatReaction(messages, { messageId, emoji, participantId, isReacted? })` shall return the conversation with that participant's reaction added (`isReacted` defaults to true) or taken back: it joins the end of the reaction's `participantIds`, a new reaction joins the end of the message's reactions, an explicit `count` steps by one, and a reaction that no longer counts anyone leaves the message. It returns the same array, and leaves the messages unchanged, when the participant already reacts that way or no message has the id. Hosts use it for agents' reactions and for the reader's `onReact`. An existing summary without ids stays unchanged. Supply its known participant ids and omit `isReacted` before applying per-participant changes.

Implementation: `src/components/chat/chat-message-view.tsx`, `src/components/chat/chat-commands.ts`, `src/components/chat/chat-reactions.ts`, `src/components/chat/use-message-context.ts`
Verification: `src/components/chat/chat-commands.test.ts`, `src/components/chat/chat.test.tsx`, `src/components/chat/chat-reactions.test.tsx`, `src/components/chat/chat-custom-emoji.test.tsx`

### UIC-CHAT-2.4 - Reply

Reply shall move focus to the composer and show above its input a banner (`ui-chat__banner`) that reads the provider string `chatReplyingTo` (`ui-chat__banner-label`) and quotes the message (`ChatQuote`, its author and an excerpt of its words: Markdown without its marks, plain text and code as written, and the names of its files when it says nothing, cut with an ellipsis between whole characters), with a Cancel reply button (`ui-chat__banner-cancel`, the `close` glyph, the `chatCancelReply` string); the banner describes the input. Cancel reply, or Escape in the composer, ends the reply; an Escape that belongs to an input method composition (`isComposing`, or key code 229) is the input method's and keeps the reply. The Escape that ends a reply is marked handled, so a Dialog or Drawer around the chat stays open until the next Escape. Sending while replying sends the message through `onSend` (or `onSendNow`, or the queue, as any message goes) with the replied message's id as its `replyTo`, and the reply ends once the host accepts it ([UIC-CHAT-3.7](#uic-chat-37---accepting-a-message)). A reply whose message leaves `messages` or is deleted (`isDeleted`) ends at once: the banner goes, the composer keeps its text and sends it through `onSend` without `replyTo`, and the message coming back does not bring the reply back. Reply works the same in an assistant chat. A message whose `replyTo` names a loaded message shows its quote; pressing the quote highlights that message ([UIC-CHAT-TRANSCRIPT-4.3](CHAT-TRANSCRIPT.md)) and moves focus to it. The highlight is a mark of the jump and ends after two seconds, so pressing the quote again jumps there again, and a search that ends or loses its match ([UIC-CHAT-5.3](#uic-chat-53---search)) never falls back to a message a quote jumped to earlier.

Implementation: `src/components/chat/chat-message-words.ts`, `src/components/chat/chat-composer.tsx`, `src/components/chat/chat-banner.tsx`, `src/components/chat/chat-message-view.tsx`, `src/components/chat/use-chat-state.ts`
Verification: `src/components/chat/chat-composer.test.tsx`, `e2e/chat.spec.ts`, `src/components/chat/chat-reply-target.test.tsx`, `src/components/chat/chat-quote-jump.test.tsx`, `src/components/chat/chat-instance-identity.test.tsx`

### UIC-CHAT-2.5 - Edit

Edit, and Up in the empty composer of a chat between people with `onEdit` (on the reader's last message that has text), shall put the composer in edit mode ([UIC-MESSAGE-COMPOSER-3.3](MESSAGE-COMPOSER.md#uic-message-composer-33---edit-mode)) with the message's first text part and its tokens, move focus to it, and show the banner reading the provider string `chatEditingMessage`. Edit and Reply move focus at once and again two frames later, for a command run from a menu that hands focus back to where it opened only then; a key or a pointer the reader presses in between keeps focus where they put it. Save calls `onEdit` with the message's id, the text and its tokens; Cancel and Escape leave edit mode. A sent message remains editable only in a chat between people while it belongs to the reader, has a text part and is present and undeleted. Otherwise the editor ends the edit and restores the previous draft without submitting anything. If only `onEdit` disappears, keep the edit and Cancel available and disable Save until the handler returns. The edit holds while it stays the same session and target (the conversation, whether it edits a message or a queued one, and its id), whatever else changes in the message, as when a reaction arrives or the host applies a save the reader goes on editing after; Edit on another message, or on a queued message with the same id, starts again from that message's words even when they are the same, so an unsaved edit is never saved to another message.

Implementation: `src/components/chat/chat-composer.tsx`, `src/components/chat/chat-composer-targets.ts`, `src/components/chat/chat-banner.tsx`, `src/components/chat/use-chat-state.ts`
Verification: `src/components/chat/chat-composer.test.tsx`, `e2e/chat.spec.ts`, `src/components/chat/chat-edit-target.test.tsx`, `src/components/chat/chat-progress.test.tsx`

### UIC-CHAT-2.6 - Delete

Delete shall call `onDelete` with the message's id once the reader confirms ([UIC-CHAT-20.3](CHAT.md)).

Implementation: `src/components/chat/chat-commands.ts`
Verification: `src/components/chat/chat-commands.test.ts`

## UIC-CHAT-3 - Composer

### UIC-CHAT-3.1 - Composer

With `composer={{ onSend, … }}`, `Chat` shall end with a `RichMessageComposer` (`ui-chat__composer`) that sends text and tokens through the required `composer.onSend`. Omitting `composer` removes the input and its commands. Composer options in this section belong to that object unless explicitly shared on `Chat`. The composer takes `placeholder`, `isDisabled`, `isPending` and `onStop`; `@` mentions the participants other than the reader and `/` inserts the chat's `commands`. With a `conversationId` it keeps its draft in the provider's storage under `chat-draft:<conversationId>`, so each conversation has its own draft. Its row of controls holds the chat's composer controls ([UIC-CHAT-3.8](#uic-chat-38---composer-controls)). It takes the chat's `shortcuts` (the chords that send, queue and send at once, [UIC-MESSAGE-COMPOSER-1.2](MESSAGE-COMPOSER.md#uic-message-composer-12---sending)), `minRows` and `maxRows`, and sends a blank message while `allowsEmptySubmit` holds, as when context the host adds carries the request, or while an attachment is complete ([UIC-CHAT-3.5](#uic-chat-35---attachments)); without them it behaves as the composer's defaults say.

Implementation: `src/components/chat/chat-composer.tsx`
Verification: `src/components/chat/chat-edit-target.test.tsx`, `src/components/chat/chat-composer.test.tsx`, `e2e/chat.spec.ts`

### UIC-CHAT-3.2 - Mention and command tokens

`Chat` shall send each token with its trigger in its `label` (`@Ana Lopez`, `/summarize`), the text the message's pill shows ([UIC-CHAT-26.4](CHAT.md#uic-chat-264---mention-and-command-tokens)), and give the composer a message's or queued message's tokens by their bare labels when it edits them. A record reference has no trigger: it goes out and comes back with its `id`, `label` and `recordType` unchanged, through `onSend`, `onReply`, `onEdit`, `onQueueChange`, the conversation's stored draft and a refused send.

Implementation: `src/components/chat/chat-model.ts`, `src/components/chat/chat-composer.tsx`
Verification: `src/components/chat/chat-model.test.ts`, `src/components/chat/chat-composer.test.tsx`

### UIC-CHAT-3.3 - Up arrow

In an assistant chat, Up in the empty composer shall recall the chat's `history` ([UIC-MESSAGE-COMPOSER-3.5](MESSAGE-COMPOSER.md#uic-message-composer-35---recalling-earlier-messages)); in a chat between people it edits the reader's last message ([UIC-CHAT-2.5](#uic-chat-25---edit)). While a message waits in the queue, Up edits the newest queued message first ([UIC-CHAT-3.4](#uic-chat-34---queue-of-follow-ups)).

Implementation: `src/components/chat/chat-composer.tsx`
Verification: `src/components/chat/chat-composer.test.tsx`, `e2e/chat.spec.ts`

### UIC-CHAT-3.4 - Queue of follow-ups

Each editable queue row shall order its controls as a reorder handle (`queue-handle`, `chatReorderQueued`), truncated text, Steer, Delete, and a three-dot menu (`queue-menu`, `chatQueueActions`) containing Edit (`queue-edit`). The count remains the accessible list label. React Aria supplies pointer and keyboard drag/drop; only the handle arms pointer dragging. Accepted reorders call `onQueueChange` with the full reordered queue, preserving IDs, quotes, tokens and attachments. Queued messages are not transcript children: the host admits through `onSend`, and the controller appends to `queue` directly while pending, adding a transcript message only on dequeue or Steer.

Each accepted gesture shall call `onQueueChange(nextQueue, operation)` once. The first argument remains the entire proposed queue for a host that replaces it directly. The second is a `ChatQueueOperation` from `/chat` or `/chat/controller`.

- An edit gives `{ type: 'edit', id, text, tokens, attachments }` with the complete resulting text, display tokens (including references) and files. Both arrays are present even when empty. Saving a change to the files alone also reports the edit. The queue retains the message's other fields, including `replyTo`.
- A removal gives `{ type: 'remove', id }`.
- A reorder gives `{ type: 'reorder', ids }` with the IDs of the entire proposed queue in order. A drop that makes no move gives no operation.
- Steer and Send now use `onSteer(id)` and `onSendNow(message)` alone. A new submission while pending goes through `onSend` unless steering applies.

A disabled chat locks the queue controls. If `onQueueChange` disappears during an edit, the editor keeps the changes and offers Cancel, disabling Save until the handler returns. A promise from an action locks that row against conflicting changes. A pending reorder locks the handles and reports Saving after the progress delay. A rejected reorder leaves the controlled order in place and reports the error through `onSendError`. Pending actions belong to their original conversation, including which rows to omit during a removal. Reusing the same message IDs in another conversation shall leave its actions available.

The reference stylesheet shall keep reorder handles at the same square button size when text truncates, aligning handles and message starts across rows. The queue uses a compact leading inset without additional row indentation, following the document direction.

With a non-empty `queue`, a `ui-chat__queue` shall show above the composer: a label (`ui-chat__queue-label`, the provider string `chatQueuedMessages` with the count) naming an ordered list (`ui-chat__queue-list`) of the queued messages (`ui-chat__queue-item`), each its text (`ui-chat__queue-text`, left out when it has none), its files as a [Chat Attachment](ATTACHMENT.md) list (`ui-chat__queue-attachments`, images as thumbnails that open the media viewer) with `onSteer`, a Steer button (`ui-chat__queue-steer`, the `send` glyph, `chatSteerQueued`) on every message but the one the composer edits, and, with `onQueueChange`, an Edit menu item (`ui-chat__queue-edit`, the `edit` glyph, `chatEditQueued`) and a Remove button (`ui-chat__queue-remove`, the `delete` glyph, `chatRemoveQueued`). Steer calls `onSteer` with the message's id, whatever its place in the queue, for a host that steers with it now, ahead of the rest of the queue (the [Chat Controller](CHAT.md#uic-chat-129---steering-without-stopping) hands it to the running reply without stopping it); the message the composer edits has none, so an unsaved edit is never sent or lost. `onSteer` and `onQueueChange` may return a promise that settles once the host has done it: while a steer's promise is pending its message publishes `data-steering` and the other messages' Steer buttons are disabled, in the conversation (`conversationId`) the steer started in only, and a Steer or Remove button whose promise is still pending after 400 ms shows itself busy ([UIC-BUTTON-2.2](BUTTON.md#uic-button-22---pending)); a message marked `isSteer: true`, one the reader steered with while the running reply could not take it, which waits first in the queue for the reply to end ([UIC-CHAT-12.9](#uic-chat-129---steering-without-stopping)), publishes `data-steering` and shows its Steer button busy at once, until it leaves the queue or no reply runs any more: the busy Steer button swaps its glyph for the library spinner, named by the provider string `chatSteerWaiting` ("Waiting to steer"), and keeps its label, while its Remove and Edit stay available; a rejection, or a throw, goes to `onSendError` (without it the error is rethrown), and the message stays. Remove calls `onQueueChange` without the message; removing the message the composer edits ends the edit on acceptance, immediately for a synchronous callback, without waiting for the host's new `queue`. A pending removal holds that edit and a failure keeps it available for another try. While the promise of a removal is pending, the next queue the chat builds (another removal, a saved edit, a reorder) leaves that message out too, so a change made before the host's new `queue` arrives never brings a removed message back. When a message leaves the queue through Steer or Remove, focus moves to the next message's Remove, else the previous one's, else the composer. Edit puts the composer in edit mode with the queued text and the banner reading `chatEditingQueued`, marks the item with `data-editing` and calls `onQueuedEditChange` with the message's id, and the edit's end (Save, Cancel, Escape, Remove, the message leaving the queue, another edit or reply) calls it with `undefined`, so the host holds that message back meanwhile, from the queue and from Steer; only these changes call it, so a handler that is a new function on each render never hears the edit end and start again; Save calls `onQueueChange` with the new text, tokens and files, and the edit ends once the host accepts it, as an edit of a message does ([UIC-CHAT-3.7](#uic-chat-37---accepting-a-message)). When the queue loses the edited message or a sent message becomes ineligible, the edit ends. The banner and `data-editing` disappear. The composer restores the original draft without sending the abandoned edit. With `onQueueChange`, the composer also sends while a reply is pending ([UIC-MESSAGE-COMPOSER-3.8](MESSAGE-COMPOSER.md#uic-message-composer-38---sending-while-a-reply-is-pending)), so the host can queue the message. With `onQueueChange` and a queued message, the Up arrow in an empty composer edits the newest queued message, before it edits the reader's last message or recalls earlier prompts ([UIC-CHAT-3.3](#uic-chat-33---up-arrow)); Escape cancels the edit. With `onSendNow`, the composer's `sendNow` chord (Ctrl+Enter by default) while a reply runs calls `onSendNow` with the text and its tokens instead of `onSend`, for a host that steers with the message ahead of the queue ([UIC-MESSAGE-COMPOSER-3.10](MESSAGE-COMPOSER.md#uic-message-composer-310---queueing-and-sending-now)); it settles as `onSend` does ([UIC-CHAT-3.7](#uic-chat-37---accepting-a-message)). The queue passed to `onQueueChange` holds every change still waiting for the host (removals, edits and reorders, in the order they were made) with the new one applied last.

Implementation: `src/components/chat/chat-queue-operations.ts`, `src/components/chat/chat-controller-state.ts`, `src/components/chat/chat-queue.tsx`, `src/components/chat/chat-composer.tsx`, `src/components/chat/chat-submit.ts`, `src/components/chat/chat-queue-item.tsx`, `src/utils/use-row-drag.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-edit-target.test.tsx`, `src/components/chat/chat-queue.test.tsx`, `src/components/chat/chat-progress.test.tsx`, `src/components/chat/chat-composer.test.tsx`, `e2e/chat.spec.ts`, `e2e/chat-native.spec.ts`, `e2e/chat-queue-layout.spec.ts`

### UIC-CHAT-3.5 - Attachments

With `onAttach`, the composer shall attach files from a drop, a paste and an attach button among its controls (the default start controls hold one, [UIC-CHAT-3.8](#uic-chat-38---composer-controls)), or from a "+" menu item ([UIC-CHAT-3.9](#uic-chat-39---composer-menu)), as [UIC-MESSAGE-COMPOSER-3.2](MESSAGE-COMPOSER.md#uic-message-composer-32---attaching-files) says; without it there is no attach button. The chat's `attachments` appear above the input as an `AttachmentList` with `onRemoveAttachment` and `onRetryAttachment`. A disabled chat hides both actions. Removing the last file returns focus to the composer. A complete file allows submission without text. The draft and queued editor use the same status as [Attachment](ATTACHMENT.md). When `status` is absent, an error means the upload failed and otherwise the file is complete. Uploading and failed files alone cannot enable submission.

Editing an already sent message changes only text and tokens. Hide the draft files and disable new attachments for the duration of that edit. A draft attachment cannot enable an empty Save. The files return on exit.

A file selection belongs to the conversation and edit session that opened the chooser. Switching conversations, resetting the session or entering or leaving an edit discards outstanding selections and closes the composer’s image viewer. Disabling the composer also discards outstanding selections. An ordinary render keeps the current picker and viewer.

While editing a queued message, the composer shall show that message's files and keep any draft files separate. Removing an existing queued file takes effect only on Save. Cancel discards those removals. Save includes files the host added to `attachments` during this edit and completed before submission, without upload feedback. The host owns the uploads, including any left on cancel or still in progress. While the host decides whether to save or remove the message being edited, the editor shall offer no Attach, Remove or Retry action. When the operation settles, the available actions reflect the current files and chat state.

Implementation: `src/components/chat/chat-composer.tsx`, `src/components/chat/chat-composer-attachments.tsx`, `src/components/chat/chat-uploads.ts`, `src/components/attachment/attachment-model.ts`
Verification: `src/components/chat/chat-composer-attachments.test.tsx`, `src/components/chat/chat-edit-target.test.tsx`, `src/components/chat/chat-queue.test.tsx`, `src/components/chat/chat-composer.test.tsx`, `e2e/chat.spec.ts`

### UIC-CHAT-3.6 - Model picker

A [Chat Model Picker](CHAT.md) the host places among the composer's controls ([UIC-CHAT-3.8](#uic-chat-38---composer-controls)) shall be disabled while the chat's `isDisabled` holds as well as with its own `isDisabled`, and show its icon alone while the composer is compact ([UIC-CHAT-22.5](CHAT.md#uic-chat-225---in-a-composer)). With `modelPicker` the chat draws the picker itself, with those props, at the end of the composer's row before the host's `composerEndControls`. The chat holds no choice of its own: the host reads the current model and effort, controlled or reported through `onModelChange` and `onEffortChange`, when it sends the reader's message.

Implementation: `src/components/chat/chat-composer.tsx`
Verification: `src/components/chat/chat-composer.test.tsx`, `e2e/chat.spec.ts`, `src/components/chat/chat-preset.test.tsx`

### UIC-CHAT-3.7 - Accepting a message

Every path that sends the reader's message takes one shape, `ChatOutgoingMessage` (`{ text, tokens?, replyTo? }`): `onSend(message)` and `onSendNow(message): void | Promise<unknown>` both carry the active quoted message ID as `replyTo`, through Enter, the immediate chord, automatic steering and a message queued while a reply runs. It submits text, tokens and quote exactly once. Synchronous acceptance clears the submitted draft and quote synchronously; a throw or rejected promise preserves them. Late acceptance clears the quote and draft together only if the same session and draft revision are still current. Retyping identical words keeps the quote for the next send, including a queued or immediate send.

`onSend`, `onSendNow`, `onEdit` and, for a queued message's edit, `onQueueChange` may return a promise that resolves once the host accepts the message (a request is stored, for example) and rejects when it does not. While it is pending, the composer publishes `data-submitting` and sends nothing more from that conversation's draft, however often the reader presses Send or the chord ([UIC-MESSAGE-COMPOSER-3.9](MESSAGE-COMPOSER.md#uic-message-composer-39---accepting-a-message)); the reader may keep typing. Once it resolves, the draft empties unless the reader has changed it since (even to the same words again), and the reply or the edit ends only if it is the same session (the reader has not left it, the conversation included, or started an edit or reply again since sending, even on the same message with the same words) and the composer still shows the message that was sent: words the reader added to the edit or reply while it waited stay, with its banner, for another Save or Send. When it rejects, or the callback throws, the text, its tokens and the reply's quote stay for another try, and `onSendError` receives the error (without `onSendError` the error is rethrown). A message settles in the conversation it was sent from. If another conversation is shown when a submission rejects, the original conversation's error handler receives it. Switching `conversationId` while it is pending neither clears nor restores another conversation's draft, reply or edit, and returning to the conversation finds its draft emptied once the message was accepted, or kept. A callback that returns nothing is accepted at once, as before. Acceptance is not the reply that follows: once accepted, `isPending` and `onStop` govern the running reply.

Implementation: `src/components/chat/chat-submit.ts`, `src/components/chat/use-chat-state.ts`, `src/utils/use-draft-submission.ts`, `src/components/message-composer/composer-message.ts`
Verification: `src/components/chat/chat-submit.test.tsx`, `src/components/chat/chat-queue.test.tsx`, `src/components/chat/chat-edit-session.test.tsx`, `src/components/chat/chat-immediate-reply.test.tsx`, `src/components/chat/chat-mac-shortcuts.test.tsx`

### UIC-CHAT-3.8 - Composer controls

`composerStartControls` and `composerEndControls` shall fill the start and end of the composer's row of controls ([UIC-MESSAGE-COMPOSER-6](MESSAGE-COMPOSER.md#uic-message-composer-6---controls)), in their order, such as a "+" menu button, an approval select, a plan toggle, a model picker or a checkbox that authorizes the request, so a host adds controls without replacing the composer. Without `composerStartControls`, the start holds the attach button (shown with `onAttach`) and, in a chat between people, the emoji button. Send or Stop ends the row unless the host placed the send button among its controls.

Implementation: `src/components/chat/chat-composer.tsx`, `labs/reference/message-composer.css`
Verification: `src/components/chat/chat-submit.test.tsx`

### UIC-CHAT-3.9 - Composer menu

A "+" menu button ([UIC-MESSAGE-COMPOSER-5](MESSAGE-COMPOSER.md#uic-message-composer-5---menu)) the host places among the composer's controls shall act on the chat's composer: the text and pills they insert are part of the message `onSend` receives, `attachFiles` hands the chosen files to `onAttach`, and toggles report to the host, which holds their state. The button is disabled while the chat's `isDisabled` holds.

Implementation: `src/components/chat/chat-composer.tsx`
Verification: `src/components/chat/chat-composer.test.tsx`, `e2e/chat-host.spec.ts`

### UIC-CHAT-3.10 - Record references

With `getReference`, `Chat` shall draw the record chips of reference tokens with it in the composer ([UIC-MESSAGE-COMPOSER-4.9](MESSAGE-COMPOSER.md#uic-message-composer-49---record-references)) and in every message ([UIC-CHAT-26.5](CHAT.md#uic-chat-265---record-references)). References come into the composer from the menu's `insertPill` ([UIC-CHAT-3.9](#uic-chat-39---composer-menu)) or a message being edited. A quote's excerpt and copied text read a reference as its label.

Implementation: `src/components/chat/chat-composer.tsx`, `src/components/chat/use-message-context.ts`, `src/components/chat/chat-model.ts`
Verification: `src/components/chat/chat-composer.test.tsx`, `src/components/chat/chat-model.test.ts`

### UIC-CHAT-3.11 - Inserting from outside the chat

Focus retries after insertion or an edit/reply command shall yield to a newer pointer or keyboard action, so opening the queue's action menu immediately after insertion remains possible.

`composer.composerHandleRef` shall receive a `ChatComposerHandle` bound to the conversation the chat shows, so a host's own control, such as a "+" button beside a record in a sidebar, adds a token to that conversation's draft without replacing the composer. `insertToken({ kind, id, label, recordType? }, { conversationId })` takes the token as `onSend` sends it, such as a record reference ([UIC-CHAT-3.10](#uic-chat-310---record-references)), and inserts it as [UIC-MESSAGE-COMPOSER-4.10](MESSAGE-COMPOSER.md#uic-message-composer-410---inserting-from-outside-the-composer) says, keeping the text, the other pills and the reply's quote, then moves focus to the composer as the chat's own commands do. It returns `inserted`, or changes nothing and returns why: `other-conversation` when the chat no longer shows the conversation the handle was made for or the one `conversationId` names (a delayed callback never reaches another conversation's draft), `disabled`, `editing` while a message or a queued message is edited, `submitting` while a sent message waits for acceptance ([UIC-CHAT-3.7](#uic-chat-37---accepting-a-message)), or `unavailable` on a saved handle after the composer is removed. Removing `composer` releases its ref. While a reply runs it inserts. `getDraft()` returns the shown conversation's draft, `{ conversationId, text, tokens }`, and `onDraftChange` receives it once when the composer appears (including after a read-only mount), after changing `conversationId`, `sessionKey` or the storage adapter of a persisted draft, and after each edit. The initial report includes the committed draft after hydration and any pending write from the previous session. This lets the host skip a token already in the draft and see when one is removed; nothing is deduplicated across conversations or the message history. Changing callback identities alone never repeats a load report.

`insertTokens(tokens, { conversationId })` inserts several tokens at once as [UIC-MESSAGE-COMPOSER-4.10](MESSAGE-COMPOSER.md#uic-message-composer-410---inserting-from-outside-the-composer) says, with the same refusals, such as the people picked in a directory or an element of a viewer. A `bare` mention (`map:C4:pin2`) has no trigger: its `label` is its text with or without the chat's display conversion, and it is sent and shown in the message as that label alone.

Implementation: `src/components/chat/chat-composer-handle.ts`, `src/components/chat/chat-composer.tsx`
Verification: `src/components/chat/chat-composer-handle.test.tsx`, `e2e/chat-host.spec.ts`

### UIC-CHAT-3.12 - Composer selection, paste and triggers

The chat shall forward the rich composer's range contract ([UIC-MESSAGE-COMPOSER-4.11](MESSAGE-COMPOSER.md#uic-message-composer-411---selection-and-ranges) to [4.13](MESSAGE-COMPOSER.md#uic-message-composer-413---host-triggers)):

- `composerInputId` is the composer's text box id, apart from the chat's `id`.
- `triggers` are the host's own trigger vocabularies.
- `onComposerPaste` is the composer's `onPaste`.
- `onComposerSelectionChange` is its `onSelectionChange`.

The `ChatComposerHandle` adds `getSelection`, `setSelection`, `replaceRange` and `replaceSelection`. Each takes `{ conversationId }` as `insertToken` does. A fragment's tokens may carry their labels as `onSend` sends them, trigger included. When the chat no longer shows the handle's conversation, or the one asked for, `getSelection` returns `null` and the others return `other-conversation`. Otherwise they return what the composer returns.

Implementation: `src/components/chat/chat-composer-handle.ts`, `src/components/chat/chat-composer.tsx`
Verification: `src/components/chat/chat-composer-handle.test.tsx`

### UIC-CHAT-3.13 - Waiting for the host

While the composer is shown, `Chat` shall render, above the queue and the composer, a `ui-chat__progress` polite live region (`role="status"`). While a promise from `onSend`, `onSendNow`, `onEdit`, `onQueueChange` or `onSteer` has been pending for 400 ms, it shows what the chat waits for: an icon (`ui-chat__progress-icon`) and the provider string `chatProgress` (`ui-chat__progress-label`) for the action, which it publishes as `data-action`: `send` ("Sending…", also a reply), `queue` ("Queuing…", a message, a reply too, sent while a reply runs with `onQueueChange`), `steer` ("Steering…", `onSteer`, `onSendNow` and a message that steers, [UIC-CHAT-3.14](#uic-chat-314---sending-options)), `save` ("Saving…", an edit of a message or a queued one, or a reorder) or `remove` ("Removing…"). It is empty otherwise, so a host that answers within 400 ms never shows it, and the reader hears the line once as it appears. The icon is the clock glyph a message waiting for delivery shows ([UIC-CHAT-TRANSCRIPT-2.8](CHAT-TRANSCRIPT.md#uic-chat-transcript-28---delivery)), unless `progressIcon` replaces it: `true` shows the library's `Spinner`, an element shows itself; either is decorative. When several wait, the line shows the latest; a wait belongs to the conversation it started in, so switching `conversationId` shows only the shown conversation's waits. Nothing can be cancelled: Stop still stops the running reply. The composer's own action button shows itself busy after the same delay ([UIC-MESSAGE-COMPOSER-3.9](MESSAGE-COMPOSER.md#uic-message-composer-39---accepting-a-message)), as do the queue's Steer and Remove buttons ([UIC-CHAT-3.4](#uic-chat-34---queue-of-follow-ups)).

A host that queues a message sent while a reply runs (`onSend` while `isPending`, with `onQueueChange`) adds it to `queue`, not to `messages`, so it never shows in the transcript before it goes out.

Implementation: `src/components/chat/chat-progress.tsx`, `src/components/chat/chat-composer.tsx`, `src/components/chat/chat-queue.tsx`, `src/core/strings/chat-widget.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-progress.test.tsx`, `e2e/chat-progress.spec.ts`

### UIC-CHAT-3.14 - Sending options

Two options, each off by default, shall govern how the reader sends. Steering during a reply (`steersWhilePending`): a new message sent while a reply runs (`isPending`), with Enter, Ctrl+Enter or Send, goes through `onSendNow`, which steers with it ahead of the queue ([UIC-CHAT-3.4](#uic-chat-34---queue-of-follow-ups)), instead of through `onSend` to be queued; it settles as `onSend` does and its wait reads "Steering…" ([UIC-CHAT-3.13](#uic-chat-313---waiting-for-the-host)). An edit and a message sent while no reply runs go as before, and without `onSendNow` and `onQueueChange` the option does nothing. Sending with a modifier (`sendsWithModifier`): the composer sends, and queues, with Ctrl+Enter (Command+Enter on macOS) only, overriding the `send` and `queue` chords of `shortcuts`, and Enter breaks the line; the send button's tooltip shows the chord.

Each option is the host's while it passes its value (`steersWhilePending`, `sendsWithModifier`); otherwise the chat holds it, starting from `defaultSteersWhilePending` or `defaultSendsWithModifier`, and keeps the reader's choice in the provider's storage under `chat-steers-while-pending` and `chat-sends-with-modifier`, for every conversation: every chat on the page under the same storage follows a change at once ([UIC-PROVIDER-6.5](PROVIDER.md#uic-provider-65---a-key-the-library-chose)). A change calls `onSteersWhilePendingChange` or `onSendsWithModifierChange` either way.

With `showCommandMenu` (off by default) and `commands`, the composer's "+" menu shall hold a section headed by the provider string `chatCommands` ("Commands") listing each command as `/label` with its description; choosing one inserts its pill as picking it after `/` does. With `showSendOptions` (off by default), the composer's "+" menu shall end with a section headed by the provider string `chatSendOptions` ("Sending") holding the options as toggles ([UIC-MESSAGE-COMPOSER-5.4](MESSAGE-COMPOSER.md#uic-message-composer-54---toggles)): `chatSteerWhilePending` ("Steer automatically", with the note `chatSteerWhilePendingNote`), always offered, whether or not a reply runs and whatever callbacks the host passes (without `onSendNow` and `onQueueChange` the choice is kept and does nothing until they come), and `chatSendWith` ("Send with") followed by the Ctrl+Enter chord. The section joins the host's own "+" menu button among the composer's controls, after its sections, or a "+" button the composer adds at the start of its row when the host placed none ([UIC-MESSAGE-COMPOSER-5.6](MESSAGE-COMPOSER.md#uic-message-composer-56---the-composers-own-sections)).

Implementation: `src/components/chat/chat-send-options.ts`, `src/components/chat/chat-composer.tsx`, `src/core/strings/chat-widget.ts`
Verification: `src/components/chat/chat-send-options.test.tsx`, `e2e/chat-progress.spec.ts`, `src/components/chat/chat-mac-shortcuts.test.tsx`, `src/components/chat/chat-preset.test.tsx`

### UIC-CHAT-3.15 - Effective composer hint

`placeholder` shall accept a string or `(hint: ChatComposerHint) => string`. The formatter receives the actual submission action (`send`, `queue`, `steer`, `save`), first resolved `shortcut`, available `sendNowShortcut` and localized `text` from `chatComposerHint`. Shortcuts follow the same pointer, modifier, edit and pending rules as the keyboard handler. A chord claimed by Queue cannot advertise Send now. Use its next reachable chord, or leave `sendNowShortcut` undefined. Omit the Save shortcut when the write handler is unavailable. Key names follow provider localization and Command on macOS. Quotes steer when automatic steering is enabled. While a response runs with automatic steering off, a quote is queued with the message and reports `queue`, as the progress line does. The host owns its empty-draft wording.

Implementation: `src/components/chat/chat-composer-hint.ts`, `src/components/chat/chat-composer.tsx`, `src/components/chat/chat-submit.ts`
Verification: `src/components/chat/chat-native-options.test.tsx`, `src/components/chat/chat-progress.test.tsx`, `e2e/chat-native.spec.ts`, `src/components/chat/chat-mac-shortcuts.test.tsx`

### UIC-CHAT-3.16 - Approval picker

With the composer's `approvalPicker`, the chat shall draw a [Chat Approval Picker](#chat-approval-picker) with those props after the composer's start controls, the host's `composerStartControls` or its own, disabled while the composer is. The chat holds no choice of its own: the host, or the controller (UIC-CHAT-12.12), reads the level from `onLevelChange` and passes it back. The `standard` preset leaves it out, as it does the model picker.

Implementation: `src/components/chat/chat-composer.tsx`, `src/components/chat/chat-preset.ts`
Verification: `src/components/chat/chat-approval-picker.test.tsx`

### UIC-CHAT-3.17 - Session info menu item

With the composer's `sessionInfo` (`ChatSessionInfo`: `models`, `workMs`, `workingSince?`, `tokens`), the chat shall add a section to the composer's "+" menu ([UIC-MESSAGE-COMPOSER-5](MESSAGE-COMPOSER.md)), after the host's sections and the chat's other own sections, headed `chatSessionSection` ("Session") and holding one item with the `info` glyph, a circled i, named by the provider string `chatSessionInfo`, "Session info"; the composer adds its "+" button for it when the host draws none. Choosing the item closes the menu and opens a popover above the composer (`ui-chat__session-info-panel`, placed at its top start), a dialog titled and named `chatSessionInfo` that takes focus and that Escape or a press outside closes, focus going back to the "+" button, holding a [Description List](DESCRIPTION-LIST.md) (`ui-chat__session-info-list`) of six rows: Provider (`chatSessionProvider`) and Model (`chatSessionModel`), the distinct providers and models of `models` in the order they first answered, joined as a list for the provider's locale, or `chatSessionUnknown` ("Not reported") when none was reported; Model work time (`chatSessionWorkTime`), `workMs` with the time since `workingSince` while the model works, read when the item is chosen, in whole hours, minutes and seconds (`chatSessionDuration`, the larger units left out while they are 0); and Input, Thinking and Output tokens (`chatSessionInputTokens`, `chatSessionThinkingTokens`, `chatSessionOutputTokens`), numbers for the provider's locale. Without `sessionInfo` there is no item. The [chat controller](#uic-chat-1217---session-details) passes it with `showSessionInfo`.

Implementation: `src/components/chat/chat-session-info-menu.tsx`, `src/components/chat/chat-composer.tsx`, `src/core/strings/chat-session-info.ts`
Verification: `src/components/chat/chat-session-info.test.tsx`, `e2e/chat.spec.ts`

## UIC-CHAT-4 - Activity and receipts

### UIC-CHAT-4.1 - Typing

The typing indicator (`ChatTypingIndicator`) shall show the names of the participants in `typingIds`, the reader left out, whether or not an assistant is thinking. It stays mounted, empty, while nobody types.

Implementation: `src/components/chat/chat.tsx`, `src/components/chat/chat-model.ts`
Verification: `src/components/chat/chat.test.tsx`, `src/components/chat/chat-model.test.ts`

### UIC-CHAT-4.2 - Thinking

`thinkingIcon` shall follow ChatStatusLine: undefined draws no indicator while thinking and the spinner while writing, `true` shows the spinner, null suppresses decoration, and a supplied nonempty node replaces it. Text, busy state and announcements remain.

An assistant's reply that streams shall end with a status line (`ChatStatusLine`, `ui-chat__status`) while the assistant thinks or acts, as long as `thinkingUntil` asks: while the reply has no parts yet and whenever it has a `statusText`, always; while its latest part is not text (reasoning or a tool call, for example), unless `thinkingUntil` is `content`. With `thinkingUntil` `content`, a reply whose latest part is in a group of steps shows no line, even with a `statusText`: the running group's own label says what the assistant does, so the reply never shows two status lines. A running compaction at the reply's end shows no line either, since its mark says it runs; one that ended shows the line again until more comes. With `thinkingUntil` `end` the line also shows while the reply's text streams in, as the `writing` activity: the busy indicator or `thinkingIcon` alone, without text. `thinkingUntil` defaults to `text`. While thinking, the line reads the reply's `statusText`, else the chat's `thinkingText`, else the provider string `chatThinking` ("Thinking…"), and shows `thinkingIcon` when given; by default its text alone shows, which the reference stylesheet shimmers. It is gone once the reply's text streams in without a `statusText` (unless `thinkingUntil` is `end`), once the reply ends, and while it waits for the reader (it then shows as `complete`, [UIC-CHAT-1.4](#uic-chat-14---message-states)).

Implementation: `src/components/chat/chat-message-view.tsx`, `src/components/chat/chat-model.ts`
Verification: `src/components/chat/chat.test.tsx`, `src/components/chat/chat-model.test.ts`, `e2e/chat.spec.ts`, `src/components/chat/chat-native-options.test.tsx`, `src/components/chat/chat-preset.test.tsx`

### UIC-CHAT-4.3 - Read receipts

`readPositions` maps a participant's id to the last message they read. Under each message, `ChatReadReceipts` shall show the participants, the reader left out, whose read position is that message.

Implementation: `src/components/chat/chat-model.ts`, `src/components/chat/chat-message-view.tsx`
Verification: `src/components/chat/chat-model.test.ts`, `src/components/chat/chat.test.tsx`

## UIC-CHAT-5 - Header and search

### UIC-CHAT-5.1 - Header

With a `title`, `headerActions`, `showSearch`, `onOpenSettings`, `onOpenHistory`, `historyMenu` or `onNewChat`, `Chat` shall start with a `ChatHeader` showing the title, the participants other than the reader, a line reading who is typing (the provider string `chatTyping`) or else the status text of the reply that streams (the latest message whose status is `streaming`, wherever it stands, so a message another participant or the host adds after it keeps the line), and as actions `headerActions`, then the search button (with `showSearch`), then the header buttons ([UIC-CHAT-5.4](#uic-chat-54---header-buttons)), so that, all present, they read from the right New chat, history, AI settings and search.

Implementation: `src/components/chat/chat.tsx`
Verification: `src/components/chat/chat.test.tsx`, `e2e/chat.spec.ts`

### UIC-CHAT-5.2 - ChatHeader

`ChatHeader.showIdentity` and the full wrapper's `showHeaderIdentity` shall default to true. False omits participant avatars without changing title, status, search or actions, independently of message `showAvatars`.

`ChatHeader` shall render a `ui-chat-header` element holding the participants' avatar (`ui-chat-header__avatar`), then a nonblank `title` as a heading (`ui-chat-header__title`) one level below its section's (3 outside a section) with the `status` line under it (`ui-chat-header__status`), both in `ui-chat-header__text`, then the `actions` (`ui-chat-header__actions`). One participant shows as a small `Avatar` with their presence, or a decorative one without it; several show as an `AvatarGroup` of three and a count that lists everyone, their presence in words as each person's second line, when pressed. Each person's description uses their nonblank `statusLabel` or the provider's localized `presenceStatus` for their `status`. A blank title omits the heading and leaves the status and actions available. The status line is shown and kept from assistive technology, since the conversation announces the same news where it happens. It forwards `className`, `id` and caller `data-*` attributes to its root.

Implementation: `src/components/chat/chat-header.tsx`
Verification: `src/components/chat/chat-header.test.tsx`, `src/components/chat/chat-search.test.tsx`, `e2e/chat.spec.ts`, `src/components/chat/chat-native-options.test.tsx`

### UIC-CHAT-5.3 - Search

With `showSearch`, the header shall offer a search button (`ui-chat__search-toggle`, the `search` glyph, the provider string `chatSearch`, `aria-expanded` and `aria-controls`) that opens a [Find Bar](FIND-BAR.md) under the header (`ui-chat__search`, labelled `chatSearch`) with focus in its find box, and closes it again. The search reads the conversation's data, not its mounted messages, so a virtualized history is searched whole: a message matches when its text holds every term of the query, ignoring case and accents (deleted messages never match). The newest match is current first; Next and Previous (Enter and Shift+Enter) step through the matches and wrap around. The current match is the transcript's highlighted message, so it is mounted, scrolled into view and marked while focus stays in the find box, and the terms themselves are marked in the messages through `TextMatch`, wherever a message shows its text: headings, paragraphs, lists, quotes, link text, table header and body cells, inline and fenced code, code parts, mentions and the text of reference chips and link references. Closing the bar (Escape, Close or the search button) clears the query and moves focus to the current match, or to the search button when there is none. Changing `conversationId` or disabling `showSearch` closes the bar and clears the query, chosen match and highlighting without a focus jump. Ordinary updates to the same conversation preserve the search. Each pass folds only the messages that changed since the last one: a message's folded text is kept while the message keeps its identity, so typing in the find bar and a reply streaming while it is open do not fold the whole conversation again.

Implementation: `src/components/chat/chat-search.tsx`, `src/components/chat/chat-model.ts`, `src/components/chat/chat.tsx`
Verification: `src/components/chat/chat-search.test.tsx`, `src/components/chat/chat-model.test.ts`, `e2e/chat.spec.ts`

### UIC-CHAT-5.4 - Header buttons

Each of `onOpenSettings`, `onOpenHistory` and `onNewChat` shall show its own small icon button in the header after the search, in that order: AI settings (`ui-chat__settings`, the `settings` glyph, the provider string `chatSettings`), history (`ui-chat__history`, the `history` glyph, `chatHistory`) and New chat (`ui-chat__new-chat`, the `chat-bubble-left-plus` glyph, `chatNew`). Without its callback a button is not drawn. Pressing a button calls its callback; the host opens its settings or list of conversations, or starts a new conversation. With `historyMenu` the history button shows without `onOpenHistory` and opens the built-in menu instead ([UIC-CHAT-5.5](#uic-chat-55---history-menu)). With `onOpenSettings` and a composer, the composer's commands also offer `/settings` (described by `chatSettingsCommand`) after the host's, unless the host has a command labelled `settings`: choosing it, from the `/` list (UIC-MESSAGE-COMPOSER-4.4) or the "+" menu's commands, calls `onOpenSettings` as the button does and inserts nothing.

Implementation: `src/components/chat/chat-header-buttons.tsx`, `src/components/chat/chat.tsx`, `src/components/chat/chat-send-options.ts`
Verification: `src/components/chat/chat.test.tsx`, `e2e/chat.spec.ts`

### UIC-CHAT-5.5 - History menu

`historyMenu` (recent conversations, the `ChatConversation` rows of a `ChatList`, in display order) shall show the history button and make it open a popover (`ui-chat__history-menu`) below the header, aligned with its end and as wide as the header up to the stylesheet's limit. Opening calls `onOpenHistory` and focuses an empty search field named and hinted by the provider string `chatHistorySearch` ("Search recent chats") above the list (`ui-chat__history-list`, a `listbox` named `chatHistory`). Each row (`ui-chat__history-item`, an `option` named by its title) shows its title on one line (`ui-chat__history-title`, ellipsized by the stylesheet) and, with a readable `time`, its age after it (`ui-chat__history-time`, its description), in whole elapsed units from `getNow` (the provider's clock when omitted) read in the provider's time zone: under a minute, minutes, hours, days, weeks, 30-day months and 365-day years, through the provider string `chatHistoryAge` (`now`, `3m`, `22h`, `4d`, `4w`, `1mo`, `1y`). A missing or unreadable time leaves no gap. The row of `conversationId` is selected. Typing keeps the rows whose title holds every typed term anywhere, ignoring case and accents. An empty list reads the provider string `noConversations` ("No conversations yet") or, while filtering, `noMatchingConversations` ("No matching conversations"), which a hidden status (`role="status"`) in the popover says once as the list empties. The row of the current conversation starts highlighted, or the first row when the list does not hold it, and the first match after each typed character; Up and Down wrap through the rows and scroll the highlighted one into view while focus stays in the search field (React Aria `Autocomplete`). A menu that opens with more than 100 conversations shall draw only the rows in view of its list and publish `data-virtualized` on it, and keeps that choice while it is open, so neither the search nor a conversation that arrives swaps the list under the reader (only a list that was empty, or that grows past 500 conversations, turns virtual while open); the arrow keys and the search reach every conversation, and the highlighted row stays in view while the rows are measured. Enter or a press on a row, the current one included, calls `onHistorySelect` with its conversation id, for the host to open it, and closes the menu. An Enter that belongs to an input method composition (`isComposing`, or the key code 229 Enter that confirms a candidate) stays the input method's and opens nothing. Escape and a press outside close it and return focus to the button. The host opens the picked conversation and passes its `title`, which heads the header before its buttons, also under the `assistant` preset ([UIC-CHAT-1.11](#uic-chat-111---presets)). The menu is separate from the search within the conversation (UIC-CHAT-5.3) and the composer's prompt history.

Implementation: `src/components/chat/chat-history-menu.tsx`, `src/components/chat/chat-header-buttons.tsx`, `src/core/strings/chat-widget.ts`
Verification: `src/components/chat/chat-history-menu.test.tsx`, `e2e/chat.spec.ts`

## UIC-CHAT-6 - Attributes

### UIC-CHAT-6.1 - Hooks, strings and caller attributes

`Chat` shall carry the hooks below, append the caller's `className` and forward `id` and caller `data-*` attributes to its root. Its parts keep their own components' hooks beside the slot classes. Its own strings come from the provider (`src/core/strings/chat-widget.ts`).

Implementation: `src/components/chat/chat.tsx`, `src/components/chat/chat-hooks.ts`, `src/core/strings/chat-widget.ts`
Verification: `src/components/chat/chat.test.tsx`

## Chat Activity

The activity family shows what an assistant does while it answers, as parts of a reply in a [Chat Transcript](CHAT-TRANSCRIPT.md). `ChatReasoning` is the assistant's reasoning: open while it streams in, collapsed to how long it took once complete. `ChatSteps` folds the consecutive reasoning and tool calls of one reply into one group: open while the run goes on, collapsed to one line summing up what it did ("Edited files, ran a command") once it ends. `ChatPlan` is the assistant's plan, an ordered list of steps that each say where they stand. `ChatStatusLine` is one live line saying what the assistant is thinking or doing now. The family has no `ChatActivity` component; `chat-activity.ts` holds the data types the parts take (`ChatReasoningData`, `ChatPlanData`, `ChatPlanStep`) and the values they derive from them.

`ChatReasoning` and `ChatSteps` are disclosures without a heading (React Aria `Disclosure`), so a reply's activity does not add to the page's outline. Unlike a `Disclosure`, they open and close on their own as the work progresses, until the reader chooses.

## UIC-CHAT-7 - Reasoning

### UIC-CHAT-7.1 - Disclosure

`ChatReasoning` shall render through the [Trace](TRACE.md) parts: a `ui-chat-reasoning` root (also a `TraceCollapsible`) holding a trigger button (`ui-chat-reasoning__trigger`, also a `TraceCollapsibleTrigger`) with one `TraceLine` holding its label (`ui-chat-reasoning__label`, also a `TraceTitle`), followed by the trace's indicator glyph (`ui-trace__collapsible-indicator`, pointing to the inline end while collapsed and down while open), then the panel (`ui-chat-reasoning__panel`, also a `TraceCollapsibleContent`, a `group` named by the trigger) holding the text (`ui-chat-reasoning__text`). The trigger's `aria-expanded` follows the panel, and the root publishes `data-expanded` while it is open. The root publishes the `status` as `data-status` and the `format` as `data-format`.

Implementation: `src/components/chat/chat-reasoning.tsx`, `src/components/chat/activity-disclosure.tsx`
Verification: `src/components/chat/chat-reasoning.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-7.2 - Streaming

While its `status` is `streaming`, `ChatReasoning` shall be open, labelled by its `title` (what the reasoning is about now, such as "Checking opening hours"), else the provider string `chatReasoningStreaming` ("Thinking…"), and its panel shall be busy (`aria-busy="true"`) while the text streams in. With `expandsAutomatically` false it stays closed while it streams, until the reader opens it; it is busy and labelled the same. With `showSpinner` it also shows a decorative busy indicator (`ui-chat-reasoning__spinner`) after the label while it streams; it is off by default, so the label alone shows the work, which the reference stylesheet shimmers.

Implementation: `src/components/chat/chat-reasoning.tsx`, `src/components/chat/activity-disclosure.tsx`, `src/core/strings/chat-activity.ts`
Verification: `src/components/chat/chat-reasoning.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-7.3 - Complete

Once its `status` is `complete`, `ChatReasoning` shall collapse, drop the busy indicator and `aria-busy`, and be labelled by the provider string `chatReasoningComplete` with `durationMs` in whole seconds, rounded: "Thought for 4 s", or minutes and seconds from a minute on ("Thought for 1 min 5 s"). Without a duration, or under half a second, the label reads "Thought for a moment".

Implementation: `src/components/chat/chat-reasoning.tsx`, `src/components/chat/chat-activity.ts`, `src/core/strings/chat-activity.ts`
Verification: `src/components/chat/chat-reasoning.test.tsx`, `src/components/chat/chat-activity.test.ts`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-7.4 - Format

`ChatReasoning` shall render its `text` as Markdown through the [Markdown](MARKDOWN.md) component by default (`format="markdown"`; the text slot is then also `ui-markdown`), in Markdown's streaming mode while its `status` is `streaming`, so incomplete syntax at the end of the text renders as it will once complete ([UIC-MARKDOWN-2.11](MARKDOWN.md#uic-markdown-211---streaming-incomplete-syntax)); and as plain text in a `<div>` with `format="plain"`, where Markdown syntax shows as written. Images in the Markdown show by `images`, `link` by default ([UIC-CHAT-26.7](#uic-chat-267---images)).

Implementation: `src/components/chat/chat-reasoning.tsx`
Verification: `src/components/chat/chat-reasoning.test.tsx`, `src/components/chat/chat-images.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-7.5 - Reader's choice

Pressing the trigger (pointer, Enter or Space) shall open or close `ChatReasoning`, and that choice shall win over the status from then on: reasoning the reader collapsed while it streams stays collapsed, and reasoning the reader opened stays open once complete. `defaultExpanded` starts it open or closed as if the reader had chosen. `isExpanded` controls it; while it is `undefined` the reasoning follows its status and the reader. `onExpandedChange` receives each state the reader requests, also while controlled. While focus is inside the panel, it does not collapse on its own; it collapses once focus leaves.

Implementation: `src/components/chat/activity-disclosure.tsx`
Verification: `src/components/chat/chat-reasoning.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-7.6 - Hooks and caller attributes

`ChatReasoning` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes to its root.

Implementation: `src/components/chat/chat-reasoning.tsx`, `src/components/chat/activity-disclosure.tsx`
Verification: `src/components/chat/chat-reasoning.test.tsx`

## UIC-CHAT-8 - Steps

### UIC-CHAT-8.1 - Group

`ChatSteps` shall render through the [Trace](TRACE.md) parts: a `ui-chat-steps` root (also a `TraceCollapsible`) holding a trigger button (`ui-chat-steps__trigger`, also a `TraceCollapsibleTrigger`) with one `TraceLine` holding the glyph of its first action's kind (`ui-chat-steps__glyph` in a `TraceIcon`, [UIC-CHAT-39.7](CHAT.md#uic-chat-397---kind)) when it has `actions` and its label (`ui-chat-steps__label`, also a `TraceTitle`), followed by the trace's indicator glyph (`ui-trace__collapsible-indicator`), then the panel (`ui-chat-steps__panel`, also a `TraceCollapsibleContent`, a `group` named by the trigger) holding the children: the consecutive reasoning and tool-call parts of one reply. The root publishes `data-expanded` while it is open and `data-running` while `isRunning`.

Implementation: `src/components/chat/chat-steps.tsx`, `src/components/chat/activity-disclosure.tsx`
Verification: `src/components/chat/chat-steps.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-8.2 - Running

While `isRunning`, `ChatSteps` shall be open, with a decorative busy indicator (`ui-chat-steps__spinner`) after its label, which is its `title` (what the run is doing now), else the provider string `chatStepsRunning` ("Working…"). With `expandsAutomatically` false it stays closed while it runs, until the reader opens it.

Implementation: `src/components/chat/chat-steps.tsx`, `src/core/strings/chat-activity.ts`
Verification: `src/components/chat/chat-steps.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-8.3 - End of the run

Once the run ends (`isRunning` is false, the default), `ChatSteps` shall collapse, drop the busy indicator and be labelled by the provider string `chatStepsComplete` with its `actions`: how many tool calls of each kind it made, kinds in order, each as a phrase in the singular for one call and the plural for more (`read` "read a file" or "read files", `edit` "edited a file", `command` "ran a command", `search` "ran a search", `fetch` "fetched a page", `other` "used a tool"), joined by commas with the first letter in upper case ("Edited files, read files, ran a command"). Calls that did not succeed are not told as done: `undoneCount` of them follow as one phrase, `chatStepsUndone` ("Edited a file, 1 step not done", or "1 step not done" alone), and an action with the count 0 has no phrase, though the first action still gives the glyph. With nothing to tell, the label is how long the run took, `durationMs` in whole seconds, rounded ("Worked for 12 s"), or "Worked for a moment" without a duration.

Implementation: `src/components/chat/chat-steps.tsx`, `src/components/chat/chat-activity.ts`, `src/core/strings/chat-activity.ts`
Verification: `src/components/chat/chat-steps.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-8.4 - Reader's choice

Pressing the trigger (pointer, Enter or Space) shall open or close `ChatSteps`, and that choice shall win over the run from then on: steps the reader collapsed while running stay collapsed, and steps the reader opened after the run stay open. `defaultExpanded`, `isExpanded`, `onExpandedChange` and focus inside the panel behave as for reasoning ([UIC-CHAT-7.5](#uic-chat-75---readers-choice)).

Implementation: `src/components/chat/activity-disclosure.tsx`
Verification: `src/components/chat/chat-steps.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-8.5 - Hooks and caller attributes

`ChatSteps` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes to its root.

Implementation: `src/components/chat/chat-steps.tsx`, `src/components/chat/activity-disclosure.tsx`
Verification: `src/components/chat/chat-steps.test.tsx`

### UIC-CHAT-8.6 - Labels and lead glyph

`completeLabel` shall label `ChatSteps` once its run ended, in place of the summary of its `actions`; while it runs its `title` labels it. `glyphKind` shall pick the kind whose glyph leads the line ([UIC-CHAT-39.7](#uic-chat-397---kind)), in place of the first action's: while the run goes on, that kind's animated glyph ([UIC-CHAT-39.10](#uic-chat-3910---animated-glyphs)) carrying `ui-chat-steps__glyph`, with no busy indicator after the label, and once it ended that kind's still glyph. Where the glyph cannot move (`animatesGlyph` false, a provider glyph for the kind, or the reader asking for reduced motion), the still glyph leads while it runs too and the busy indicator stays after the label (UIC-CHAT-8.2). Without `glyphKind` the line keeps the first action's glyph and the busy indicator after its label.

Implementation: `src/components/chat/chat-steps.tsx`, `src/components/chat/tool-call-running-glyph.tsx`
Verification: `src/components/chat/chat-steps.test.tsx`

## UIC-CHAT-9 - Plan

### UIC-CHAT-9.1 - Parts

`ChatPlan` shall render a `ui-chat-plan` root holding a header (`ui-chat-plan__header`) with the `title`, when given (`ui-chat-plan__title`), and the progress (`ui-chat-plan__progress`), then an ordered list (`ui-chat-plan__list`) of the `steps` in order, named by the title or else the provider string `chatPlan` and described by the progress. Each step is a list item (`ui-chat-plan__step`) holding its status glyph (`ui-chat-plan__glyph`) or busy indicator (`ui-chat-plan__spinner`) and its label (`ui-chat-plan__label`).

Implementation: `src/components/chat/chat-plan.tsx`
Verification: `src/components/chat/chat-plan.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-9.2 - Step status

Each step shall publish its `status` as `data-status` and show it with a decorative glyph: `pending` the `pending` glyph, `done` the `success` glyph, `failed` the `error` glyph and `skipped` the `skipped` glyph; a step `in-progress` shows the busy indicator in place of a glyph and is the current step (`aria-current="step"`). After the label, visually hidden status words from the provider string `chatPlanStepStatus` ("Pending", "In progress", "Done", "Failed", "Skipped") say where it stands. A step whose status the library does not know, as stored or streamed data can hold, shows as `pending`.

Implementation: `src/components/chat/chat-known-values.ts`, `src/components/chat/chat-plan.tsx`, `src/core/strings/chat-activity.ts`, `src/core/glyphs.tsx`
Verification: `src/components/chat/chat-plan.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-9.3 - Progress

The progress shall read the provider string `chatPlanProgress` with the number of steps done and of all steps ("2 of 5 done").

Implementation: `src/components/chat/chat-plan.tsx`, `src/components/chat/chat-activity.ts`, `src/core/strings/chat-activity.ts`
Verification: `src/components/chat/chat-plan.test.tsx`, `src/components/chat/chat-activity.test.ts`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-9.4 - Announcements

`ChatPlan` shall announce the steps whose status changed in a visually hidden polite status, worded by the provider string `chatPlanChanged` ("Book the hotel: done. Pack the bags: in progress"), at most once every two seconds: changes that arrive sooner wait for the rest of the interval and are announced together, each with its latest status. The statuses of the first render, and steps added as pending, are not announced.

Implementation: `src/components/chat/chat-plan.tsx`, `src/components/chat/activity-announcer.tsx`, `src/components/chat/chat-activity.ts`, `src/core/strings/chat-activity.ts`
Verification: `src/components/chat/chat-plan.test.tsx`, `src/components/chat/chat-activity.test.ts`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-9.5 - Hooks and caller attributes

`ChatPlan` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes and `id` to its root.

Implementation: `src/components/chat/chat-plan.tsx`
Verification: `src/components/chat/chat-plan.test.tsx`

## UIC-CHAT-10 - Status line

### UIC-CHAT-10.1 - Line

While `isRunning` (the default), `ChatStatusLine` shall render a `ui-chat-status-line` root holding the caller's decorative `icon` (`ui-chat-status-line__icon`, hidden from assistive technology) or, on request, a decorative busy indicator (`ui-chat-status-line__spinner`), and its `text` (`ui-chat-status-line__text`), such as "Searching trains…". Without a `text`, or with an empty one, it reads the provider string `chatThinking` ("Thinking…"). A stylesheet may animate the text, such as a shimmer of color across it, or the icon, and should stop under reduced motion; the reference stylesheet also rests it while it is scrolled out of view, and does the same for the labels of streaming reasoning and a running group. The visible text stays out of the accessibility tree, which hears it through the announcement ([UIC-CHAT-10.2](#uic-chat-102---announcements)). The root publishes `activity` as `data-activity`: with `thinking` (the default) it shows as above; with `writing` (the assistant writes its answer) it shows the busy indicator or icon alone, without text, and announces nothing. Once `isRunning` is false the line renders nothing. An omitted (`undefined`) `icon` draws no indicator while thinking, so the text alone says the assistant works and a stylesheet animates it, and the busy indicator while writing. `true` shows the busy indicator in either activity. Explicit `null`, `false` or empty text suppresses the decorative indicator without changing the text or announcements; `0` draws in the icon slot.

Implementation: `src/components/chat/chat-status-line.tsx`
Verification: `src/components/chat/chat-status-line.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-10.2 - Announcements

`ChatStatusLine` shall announce its text in a visually hidden polite status when the line appears and whenever the text changes, at most once every two seconds: a text that arrives sooner waits for the rest of the interval, and only the latest waiting text is announced. The wait never outlasts that interval, also when the device's clock was set back meanwhile. Inside a chat transcript the line has no status of its own: the transcript's live region announces the text ([UIC-CHAT-TRANSCRIPT-3.6](CHAT-TRANSCRIPT.md#uic-chat-transcript-36---announcing-new-messages)), since a streaming message is busy and would hold it back.

Implementation: `src/components/chat/chat-status-line.tsx`, `src/components/chat/activity-announcer.tsx`
Verification: `src/components/chat/chat-status-line.test.tsx`, `e2e/chat-chat-activity.spec.ts`, `src/components/chat/activity-announcer.test.tsx`

### UIC-CHAT-10.3 - Hooks and caller attributes

`ChatStatusLine` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes and `id` to its root.

Implementation: `src/components/chat/chat-status-line.tsx`
Verification: `src/components/chat/chat-status-line.test.tsx`

## Chat Controller

`useChatController(options)` turns a host's `send` function, which streams an assistant's reply as library events, into the state and callbacks of a chat: the messages with their streaming reply, stop, retry, errors, a queue of follow-ups, approvals, questions, the reader's prompt history and uploads. It has no backend of its own: `send` talks to whatever service the host uses, and an adapter of a few lines maps that service's stream onto the events below. The hook returns the state, imperative `send`, `sendNow`, `steer`, `stop`, `retry`, `updateMessages`, `setReaction` and `resetConversation`, and `props`, everything a chat needs to spread into it. `reduceChatStream`, the pure reducer the hook folds events with, is exported for hosts that keep the conversation themselves.

Messages are [`ChatMessageData`](CHAT.md) values whose content is an ordered list of typed parts ([Chat Parts](CHAT.md)). The reader's messages carry `authorId: currentUserId`, the replies `authorId: assistantId`.

## Stream events

`send(messages, { signal, waitFor })` returns an async iterable of plain objects, one per step of the reply:

| Event              | Fields                                              | Effect on the reply                                                                                                 |
| ------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `text-delta`       | `text`                                              | Appends to the open text part, or starts a streaming text part.                                                     |
| `update-delta`     | `id`, `text`                                        | Appends to the assistant's update `id` between its steps, or starts it, streaming; a chat can leave it out.         |
| `reasoning-delta`  | `id`, `text`                                        | Appends to the reasoning part `id`, or starts it, streaming.                                                        |
| `reasoning-end`    | `id`, `durationMs?`                                 | Completes the reasoning part `id`.                                                                                  |
| `tool-call`        | `id`, `name`, `label?`, `target?`, `kind?`, `args?` | Adds the tool call `id`, running, or updates it. Approval locks its name, target and arguments.                     |
| `tool-result`      | `id`, `result?`, `error?`, `durationMs?`            | Ends the tool call `id`: `failed` with an `error`, else `succeeded`; a denied call stays denied.                    |
| `approval-request` | `id`, `scopeLabel?`, `await?`                       | Puts the tool call `id` in `approval-requested`, or runs it auto-approved when the reader always allows its tool.   |
| `question`         | `id`, `questions`, `await?`                         | Adds a pending question card.                                                                                       |
| `compaction`       | `id`, `status`, `tokensBefore?`, `tokensAfter?`     | Adds the mark of a compaction, or moves the one with its `id` on, keeping the tokens it leaves out.                 |
| `usage`            | `tokens`, `window?`                                 | None: the controller keeps how much of the model's window the conversation takes.                                   |
| `model`            | `model`, `provider?`                                | None: the controller notes the model that writes the reply ([UIC-CHAT-12.17](#uic-chat-1217---session-details)).    |
| `tokens`           | `input?`, `reasoning?`, `output?`                   | None: the controller adds the tokens a step consumed ([UIC-CHAT-12.17](#uic-chat-1217---session-details)).          |
| `plan`             | `id`, `title?`, `steps`                             | Adds the plan `id`, or replaces its title and steps.                                                                |
| `plan-step`        | `planId`, `stepId`, `status`                        | Moves one step of a plan.                                                                                           |
| `source`           | `source`                                            | Adds a source to the reply's one sources part, or replaces the source with its `id`.                                |
| `file`             | `attachment`                                        | Adds a file to the files part just before it, or starts a files part.                                               |
| `code`             | `id?`, `code`, `language?`, `title?`, `variant?`    | Adds a code block (`variant: 'terminal'` for terminal output), or replaces the one with its `id`.                   |
| `diff`             | `id?`, `title?`, `oldText`, `newText`               | Adds a diff, or replaces the one with its `id`.                                                                     |
| `custom`           | `id?`, `name`, `data?`                              | Adds a part the host draws itself, or replaces the one with its `id`.                                               |
| `reaction`         | `emoji`, `messageId?`, `isReacted?`                 | None: the assistant reacts to another message, or takes it back ([UIC-CHAT-12.8](#uic-chat-128---agent-reactions)). |
| `status`           | `text`                                              | Sets the reply's `statusText`; an empty text clears it.                                                             |
| `finish`           |                                                     | Ends the reply.                                                                                                     |
| `error`            | `message`                                           | Ends the reply as failed with `message`.                                                                            |

## UIC-CHAT-11 - Reducer

### UIC-CHAT-11.1 - Text

`reduceChatStream(reply, event, context)` shall append a `text-delta` to the reply's open text part, the last part other than its sources list, while that part streams, and start a new streaming text part otherwise. Adding a part of any other kind, except a source, shall complete the open text part, so text after a tool call starts a new text part while sources arriving between citations do not split the text.

Implementation: `src/components/chat/chat-stream.ts`, `src/components/chat/chat-stream-parts.ts`
Verification: `src/components/chat/chat-stream.test.ts`

### UIC-CHAT-11.2 - Reasoning

A `reasoning-delta` shall append to the reasoning part with its `id`, or add that part streaming, and complete any other streaming text or reasoning part. A `reasoning-end`, or any part added after the reasoning, shall complete it with the event's `durationMs`, else the duration `context.getElapsed(id)` reports.

Implementation: `src/components/chat/chat-stream.ts`, `src/components/chat/chat-stream-parts.ts`
Verification: `src/components/chat/chat-stream.test.ts`

### UIC-CHAT-11.3 - Tool calls

A `tool-call` shall add a running call or merge new fields into the call with its `id`, preserving status. Its arguments may stream until approval is requested. A `tool-result` shall mark the call `failed` with its `error`, else `succeeded` with its `result`, and set its duration from the event, else from `context.getElapsed(id)`; a denied call keeps its status and takes the result or error.

Once an approval is requested, including automatic approval, the name, target and arguments are fixed. The reducer throws on a change to these fields. Use a new ID and request approval again for a different operation. Labels and other display fields can still change. Omit unchanged inputs when streaming a label. Supplied arguments are compared by `Object.is`, so object arguments must keep their original immutable reference. A `tool-call` event only contributes its ID, name, label, target, kind and arguments. Supplying an entire card cannot change status, approval or result.

Implementation: `src/components/chat/chat-stream.ts`, `src/components/chat/chat-requests.ts`
Verification: `src/components/chat/chat-stream.test.ts`, `src/components/chat/chat-run.test.ts`

### UIC-CHAT-11.4 - Approval requests

An `approval-request` shall put the tool call `id` in `approval-requested` with `approval.scopeLabel`. When `context.alwaysAllowed` holds the call's tool name, or `context.autoApproves` holds, the call shall run instead, with `approval.isAutoApproved` and no pending decision.

Implementation: `src/components/chat/chat-stream.ts`
Verification: `src/components/chat/chat-stream.test.ts`

### UIC-CHAT-11.5 - Questions and plans

A `question` shall add a pending question card. A `plan` shall add a plan, or replace the title and steps of the plan with its `id`, and a `plan-step` shall move that step to its status. A part arriving again with an `id` the reply holds shall merge into it in place, keep its status and leave the open text part open, so an answered card stays answered and a plan update does not split the text.

Implementation: `src/components/chat/chat-stream.ts`, `src/components/chat/chat-stream-parts.ts`
Verification: `src/components/chat/chat-stream.test.ts`

### UIC-CHAT-11.6 - Sources, files, code, diffs and custom parts

A `source` shall go into the reply's one sources part, created where the first source arrives with the `id` `sources` (so the reader's choice to open it is kept, [UIC-CHAT-30.1](CHAT.md#uic-chat-301---readers-choices)), replacing a source with the same `id`, so `[n]` markers number the sources in arrival order. A `file` shall join the files part just before it, or start one. `code`, `diff` and `custom` shall add their part, or replace the part of their type with their `id`.

Implementation: `src/components/chat/chat-stream.ts`, `src/components/chat/chat-stream-parts.ts`
Verification: `src/components/chat/chat-stream.test.ts`

### UIC-CHAT-11.7 - Status, finish and errors

A `status` shall set the reply's `statusText`, and an empty text shall clear it. A `finish`, or natural exhaustion of the controller's event iterator, shall successfully settle the stream: streaming parts complete, the status line clears, and approvals and questions that wait for the reader stay. Running tool calls with `approval.decision: 'approved'` or `'always'`, or `approval.isAutoApproved: true`, shall remain running until a later `tool-result` succeeds or fails them, even if another request delays continuation. Pending calls and other running calls shall be cancelled. An `error` shall end the reply with `status: 'error'` and its `message` as `error`, cancel every unfinished tool call regardless of approval, and dismiss pending questions. Stopping shall likewise cancel unfinished calls. Terminal tool states shall stay unchanged on settlement.

Implementation: `src/components/chat/chat-stream.ts`, `src/components/chat/chat-stream-parts.ts`
Verification: `src/components/chat/chat-stream.test.ts`, `src/components/chat/chat-continuations.test.ts`

### UIC-CHAT-11.8 - Purity

The reducer shall return a new reply and leave the given one unchanged, keep the identity of the parts an event does not touch, and change nothing for an event about a part the reply does not hold (a result for an unknown call, a step of an unknown plan) or an event of a type it does not know.

Implementation: `src/components/chat/chat-stream.ts`, `src/components/chat/chat-stream-parts.ts`
Verification: `src/components/chat/chat-stream.test.ts`

### UIC-CHAT-11.9 - Updates

An `update-delta` shall append to the update with its `id`, or add it as a streaming text part with that `id` and `isUpdate: true`, and complete any other streaming text or reasoning part. Any part added after it completes it, a `text-delta` too: the answer never joins an update, and an update never joins the answer.

Implementation: `src/components/chat/chat-stream.ts`
Verification: `src/components/chat/chat-stream.test.ts`

### UIC-CHAT-11.10 - Compaction

A `compaction` shall add the mark of a compaction (UIC-CHAT-47.3), completing streaming text and reasoning, or move the one with its `id` on to the event's `status`, keeping the `tokensBefore` and `tokensAfter` the event leaves out. One still running when the reply ends shall become `complete`, or `stopped` when the reply was stopped or failed. A `usage` shall leave the reply unchanged ([UIC-CHAT-12.13](#uic-chat-1213---room-in-the-models-window)).

Implementation: `src/components/chat/chat-stream.ts`, `src/components/chat/chat-stream-parts.ts`
Verification: `src/components/chat/chat-stream.test.ts`

## UIC-CHAT-12 - Runs

### UIC-CHAT-12.1 - Sending

`send({ text, tokens?, replyTo? })` shall add the reader's message (quoting `replyTo` when set) (a files part with the uploaded attachments, then a text part with the mentions and commands as `tokens`) and an empty assistant reply with `status: 'streaming'`, set `isPending`, and call the host's `send` with the conversation ending with the reader's message, an `AbortSignal` and `waitFor`. Each event shall fold into the reply as it arrives; `finish`, or the iterable ending, completes the reply and clears `isPending`. `finish` completes it at once, exactly once, before the controller waits for the iterable's own cleanup (its `finally` blocks), so queued messages and continuations go ahead meanwhile, and a cleanup that fails afterwards neither turns the reply into an error nor goes unhandled. The folded reply shall reach the conversation once per animation frame, or after a quarter of a second where no frame comes, as in a background tab (after the current task where there are no frames at all, as on the server), so a burst of deltas in one frame notifies the controller's readers, and renders `Chat`, once. An approval request or a question, `finish`, an error, a response from the reader and a host's `updateMessages` write what streamed so far at once. Stop, Send now and Steer also write every event received before the interruption, including text waiting for the next frame. Later events from that reply are ignored. Replacing the entire conversation drops the old reply and its pending events. Blank text without uploaded files sends nothing, unless `send(message, { allowsEmpty: true })` asks for it. `props.composer.onSend` and `props.composer.onSendNow` send what the chat's composer sends, a blank message too: the composer lets one through only with `allowsEmptySubmit` ([UIC-CHAT-3.1](#uic-chat-31---composer)), so the option and the controller agree. An empty streaming reply means the assistant has not answered yet. New messages take ids unique across sessions: a counter after a random UUID for the controller (16 random characters where the browser offers no `crypto.randomUUID`), so they never clash with stored ones.

An ordinary send followed immediately by `finish` publishes one start and one completion. Each change to the streaming status is published alongside its matching pending state. Updates that keep the same message do not copy the history or notify subscribers.

Implementation: `src/components/chat/chat-controller.ts`, `src/components/chat/chat-engine.ts`, `src/components/chat/chat-run.ts`, `src/components/chat/chat-reply.ts`, `src/components/chat/chat-controller-state.ts`, `src/components/chat/chat-turns.ts`
Verification: `src/components/chat/chat-controller.test.tsx`, `src/components/chat/chat-stream-coalescing.test.ts`, `src/components/chat/chat-controller-state.test.ts`, `src/components/chat/chat-run.test.ts`

### UIC-CHAT-12.2 - Status line

While a reply runs, `statusText` shall be the reply's status line, which `status` events set; it is `undefined` once the reply ends.

Implementation: `src/components/chat/chat-controller.ts`
Verification: `src/components/chat/chat-controller.test.tsx`

### UIC-CHAT-12.3 - Stop

`stop()` shall abort the signal and end the reply at once with `status: 'cancelled'`, keeping the text it streamed, cancelling unfinished tool calls and approvals and dismissing pending questions; events that still arrive change nothing. Unmounting the hook's component stops the running reply the same way.

Implementation: `src/components/chat/chat-engine.ts`, `src/components/chat/chat-run.ts`, `src/components/chat/chat-stream-parts.ts`
Verification: `src/components/chat/chat-controller.test.tsx`, `e2e/chat-chat-controller.spec.ts`

### UIC-CHAT-12.4 - Errors and retry

An `error` event, or `send` throwing or rejecting, shall end the reply with `status: 'error'` and the event's message, the thrown error's message, or the provider string `chatReplyFailed`. `retry()` shall run the failed turn again: it replaces the failed reply, where it stands, with a new one streamed to the conversation before it, or, when the failed run continued an earlier reply, restores that reply as it stood and continues it again. It does nothing while a reply runs or when the controller's reply did not fail. `props.onRetry(messageId)` retries only when `messageId` is that failed reply. The controller finds its reply by id, never by place, so messages the host adds after it through `updateMessages` (another participant's, a notice) change nothing: retry, `statusText`, continuing after a response and sending's dismissals all reach the reply, a continuation sends the conversation up to and including the reply and streams into it in place, and the added messages stay after it.

`props.canRetry(message)` reflects the same eligibility as `props.onRetry`. It returns true only for the current failed reply while idle. After `resetConversation` restores a conversation, only a failed last message that the controller's assistant wrote is its reply: another participant's failed message cannot be retried. Deleted replies, earlier errors and delivery failures alone are ineligible.

Implementation: `src/components/chat/chat-engine.ts`, `src/components/chat/chat-run.ts`, `src/core/strings/chat-controller.ts`, `src/components/chat/chat-turns.ts`
Verification: `src/components/chat/chat-controller.test.tsx`, `src/components/chat/chat-responses.test.ts`, `e2e/chat-chat-controller.spec.ts`, `src/components/chat/chat-run.test.ts`

### UIC-CHAT-12.5 - Queue

`send` and `sendNow` take the message as `{ text, tokens?, replyTo? }`, as `onSend` and `onSendNow` do, and carry the quoted message ID into the outgoing message, so Reply works with the controller ([UIC-CHAT-2.4](#uic-chat-24---reply)); a queued entry keeps its `replyTo` until it goes out, also through Steer. Pending ordinary sends enter only the queue until dispatched; they never appear transiently in the transcript.

A message sent while a reply runs shall wait in `queue` (`{ id, text, tokens?, replyTo?, attachments?, isSteer? }`), which `props.composer.onQueueChange` replaces so the reader can edit, reorder or remove queued messages. When a reply finishes, the first queued message goes out as the next turn, and so on in order. A stopped or failed reply holds the queue: the reader's next message joins its end and the first queued message goes out, and a retried reply that finishes resumes it. A finished reply that still waits for the reader (an approval request or a question card, [UIC-CHAT-13.5](#uic-chat-135---parts-awaiting-the-reader)) holds the queue too, awaited or not: a message queued before the request existed never answers it. The reader's response continues the reply and the queue goes on once that continuation finishes; a message the reader sends meanwhile supersedes the request ([UIC-CHAT-13.4](#uic-chat-134---sending-dismisses)), joins the queue's end and the first queued message goes out. `sendNow(message)` (and `props.composer.onSendNow`) steers with the message at once, ahead of the queue, with the complete attachments as `send` takes them, and never stops the running reply ([UIC-CHAT-12.9](#uic-chat-129---steering-without-stopping)). Without a running reply it sends the message as the next turn, and it sends nothing blank. `steer(id)` (and `props.composer.onSteer`) takes the queued message `id` out of the queue and steers with it as `sendNow` does, with its own tokens and attachments; the rest of the queue goes on as before. It steers with any queued message, whatever its place; an id that is not queued, or the one being edited, does nothing. `props.composer.onQueuedEditChange(id)` records the queued message the reader edits, and `undefined` the edit's end: while it is edited that message never goes out, so when it is the next to go the queue waits, and goes on with its saved text once the edit ends; the messages before it go out as usual, and the others can still steer. While the queue waits for the edit, it goes on if a reorder puts an unedited message first or a removal takes the edited message out. A reply that starts meanwhile (a steer, a message sent now) takes that wait over: how it ends decides whether the queue goes on, so the edit's end sends nothing after a reply the reader stopped or that failed.

Implementation: `src/components/chat/chat-engine.ts`
Verification: `src/components/chat/chat-controller.test.tsx`, `e2e/chat-chat-controller.spec.ts`

### UIC-CHAT-12.6 - History

`props.composer.history` shall list the reader's messages that are not deleted, oldest first, for the composer's Up-arrow recall, including messages from `initialMessages`: each as the composer edits it, its text parts joined by a blank line with their mentions, commands and references as the composer's tokens (bare labels, at their place in the joined text), so a recalled message is sent with the same tokens as the first time. The controller shall reuse entries for messages that keep the same `parts` array and keep the history list's identity while an assistant reply streams.

Implementation: `src/components/chat/chat-controller.ts`, `src/components/chat/chat-model.ts`
Verification: `src/components/chat/chat-controller.test.tsx`, `src/components/chat/chat-reply.test.ts`

### UIC-CHAT-12.7 - Timing

The controller shall time each reasoning part and tool call from its first event, and give that duration to the reducer for those the stream ends without `durationMs`. It reads the provider clock (`getNow` of [Provider](PROVIDER.md)) for these times and for the `createdAt` of the messages it adds, so a host clock dates them as it dates `RelativeTime`.

For calls spanning continuations of the same reply, timing includes the wait for approval. The controller carries only unfinished call timestamps across successful runs. An explicit `durationMs` takes precedence. Completion, cancellation and conversation reset discard the associated timers.

Implementation: `src/components/chat/chat-run.ts`, `src/components/chat/chat-engine.ts`, `src/components/chat/chat-controller.ts`
Verification: `src/components/chat/chat-controller.test.tsx`, `src/components/chat/chat-continuations.test.ts`

### UIC-CHAT-12.8 - Agent reactions

A `reaction` event shall add the assistant's (`assistantId`) reaction with `emoji` to the message `messageId`, by default the reader's last message before the reply (the one it answers), or take it back with `isReacted: false`, as `setChatReaction` does ([UIC-CHAT-2.3](#uic-chat-23---reactions)). It writes at once, after what the reply streamed so far, and leaves the reply unchanged; `reduceChatStream` returns the reply as it is. `setReaction({ messageId, emoji, isReacted?, participantId? })` shall do the same at any time, as the assistant unless `participantId` names another participant, such as another agent. Neither changes the conversation when nothing changes.

Implementation: `src/components/chat/chat-run.ts`, `src/components/chat/chat-engine.ts`, `src/components/chat/chat-controller.ts`, `src/components/chat/chat-stream.ts`, `src/components/chat/chat-reactions.ts`
Verification: `src/components/chat/chat-reactions.test.tsx`

### UIC-CHAT-12.9 - Steering without stopping

A steer (`steer`, `sendNow`, and the composer's `onSteer` and `onSendNow`) shall never stop the running reply, its tool calls or its `signal`. When the host gave the run a handler with `context.onSteer(handler)`, the reply so far stays where it is, `complete`, with its running calls and reasoning; the reader's message follows it with `isSteer: true`, so the transcript keeps the view where it is ([UIC-CHAT-TRANSCRIPT-1.5](CHAT-TRANSCRIPT.md#uic-chat-transcript-15---anchoring-the-readers-message)); `handler` receives that message; and the run streams on into a new reply after it, which becomes the controller's reply. Events that name a reasoning part, tool call or plan an earlier reply of the run holds (a call's result, an approval request, a plan step) land in that reply, and the rest in the new one. Responses to requests in an earlier reply reach the run's `waitFor` as before. When the run ends, its earlier replies stay `complete`; a stop or a failure cancels their unfinished calls and shows on the current reply. After a run that finished, an earlier reply that waits for the reader or has a response to continue with does so as a reply of its own does ([UIC-CHAT-13.2](#uic-chat-132---responses-that-continue-the-reply)), and holds the queue meanwhile. A message sent while the run goes on dismisses what an earlier reply still asks, as it does for the current one ([UIC-CHAT-13.4](#uic-chat-134---sending-dismisses)). Without a handler, the steer waits first in the queue, marked `isSteer: true` so its row shows that it waits ([UIC-CHAT-3.4](#uic-chat-34---queue-of-follow-ups)), and goes out as soon as the reply finishes. A stopped or failed reply, or one that waits for the reader, holds it as any queued message, without the mark. `onSteer` returns a function that takes the handler back; a later handler replaces it, and none runs once the run ends.

Implementation: `src/components/chat/chat-engine.ts`, `src/components/chat/chat-turns.ts`, `src/components/chat/chat-run.ts`, `src/components/chat/chat-steer.ts`
Verification: `src/components/chat/chat-controller.test.tsx`, `src/components/chat/chat-run.test.ts`, `src/components/chat/chat-steer-earlier.test.tsx`

### UIC-CHAT-12.10 - Preparing a steer

`sendNow(message, { prepare })` and `steer(id, { prepare })` shall hand `prepare` the exact message, with its complete attachments, once, just before it goes into a running reply whose host takes steers ([UIC-CHAT-12.9](#uic-chat-129---steering-without-stopping)), a message of files without text too. When `prepare` returns, the steer goes on as 12.9 says. When it throws, nothing reaches the handler or the transcript, the error reaches the caller, a message sent now waits first in the queue, as a steer the reply cannot take does, with the files it took from the composer, and a queued message keeps its place. An idle send, a steer without a handler (it waits in the queue and goes out as the next turn), a blank message `sendNow` drops, an id that is not queued and the message being edited call no `prepare`.

Implementation: `src/components/chat/chat-engine.ts`, `src/components/chat/chat-controller-state.ts`
Verification: `src/components/chat/chat-steer-prepare.test.tsx`

### UIC-CHAT-12.11 - Updates

`useChatController({ showUpdates })` shall pass `showUpdates` (default `true`) in its `props`, so the chat shows the assistant's updates or leaves them out ([UIC-CHAT-1.13](#uic-chat-113---updates)) as the host changes it, also while a reply runs. An `update-delta` that names an update an earlier reply of the run holds goes on there after a steer, as reasoning does (UIC-CHAT-12.9). `messages`, `updateMessages` and `send` always have the updates, marked `isUpdate`.

Implementation: `src/components/chat/chat-controller.ts`, `src/components/chat/chat-steer.ts`
Verification: `src/components/chat/chat-updates.test.tsx`, `e2e/chat-updates.spec.ts`

### UIC-CHAT-12.12 - Approval levels

`useChatController({ approvalLevels })` shall offer the reader the host's approval levels in its chat: `props.composer.approvalPicker` holds the levels and the level in force, the first available one until the reader chooses ([UIC-CHAT-45.4](#uic-chat-454---level-in-force)). A choice puts the level in force, `approvalLevel` reads it, such as to store it with the conversation, and `setApprovalLevel(id)` puts a stored one back; an unlisted id changes nothing. `approvalLevel` and `onApprovalLevelChange` control it instead. Without levels no picker shows and every request asks as before. The send function reads the level in force as its reply starts from `context.approvalLevel`, the same for that reply. At a level with `autoApproves` the controller approves each approval request as it arrives without asking, as for a tool always allowed (UIC-CHAT-11.4): an awaited one hands its waiter an automatic approval, another continues the reply once it finishes. This follows the level in force now, also during a running reply; a request already waiting still waits for the reader, and questions always ask. A level the host made unavailable (`isDisabled`) approves nothing on its own, even while it stays in force, so turning off an automatic level makes the assistant ask again. The level stays when `resetConversation` replaces the conversation.

Implementation: `src/components/chat/chat-controller.ts`, `src/components/chat/chat-controller-approval.ts`, `src/components/chat/chat-run.ts`, `src/components/chat/chat-stream.ts`
Verification: `src/components/chat/chat-approval-picker.test.tsx`, `e2e/chat-approval-picker.spec.ts`

### UIC-CHAT-12.13 - Room in the model's window

The host condenses the conversation, since only it knows what the model is sent; the controller shall tell it when, and mark where in the chat. A `usage` event tells how many tokens the conversation takes and, when known, how many the model reads: the controller's `contextUsage` holds the last one, `setContextUsage` puts a stored one back or forgets it, and `resetConversation` forgets it. A completed compaction sets the tokens to its `tokensAfter`, or forgets the usage when it has none, until the next `usage`. `needsCompaction()` is true once the tokens reach a share of the window, 0.8 unless the `compactsAt` option sets another (clamped to 0 to 1); it is false while either figure is unknown and while a compaction runs, and reads the latest state, so the host can ask it before each request to the model, also between the steps of one reply. The host marks its compaction with `compaction` events ([UIC-CHAT-11.10](#uic-chat-1110---compaction)), and `isCompacting` is true while the running reply holds one that runs. The messages keep every message: a compaction changes only what the host sends.

Implementation: `src/components/chat/chat-controller.ts`, `src/components/chat/chat-context-room.ts`, `src/components/chat/chat-run.ts`, `src/components/chat/chat-engine.ts`
Verification: `src/components/chat/chat-controller-compaction.test.tsx`, `e2e/chat-chat-controller.spec.ts`

### UIC-CHAT-12.14 - Voice session

`useChatController({ voice })` shall offer live voice beside the text chat ([Chat Voice](CHAT-VOICE.md)): the handler gets each `ChatVoiceCommand` the reader gives, with the `ChatVoiceContext` of its session, and only passes it on to the owner of the audio, which reports back through `context.emit`. Without a handler `voice` and `props.voice` are `undefined`, whatever the setup. `voiceSetup` is what the host offers; a new one replaces the controller's at any time and sends no command, and `onVoiceSetupChange` reports a choice the reader made in it. `voice.start()` opens a session with what is chosen (`false` while `unavailable` or already on); `voice.end()` asks the host to end it, which still takes its last turns until the host reports `off`. `context.isCurrent()` is `false` once its session ended or another took over, and what it reports then changes nothing. `voice.apply(request)` does what a control reported when the setup offers it: mute requests wait for the host's `microphone` or `speaker-muted` event; another provider, model or voice ends a running session and starts a new one, the current one reports nothing; Retry starts again after a disconnection or a failure, or reconnects at once while reconnecting. A `renewed` event keeps the session, its turns and its number. An `error` shows until the state changes or it is dismissed (the same state told again leaves it); a fatal one ends the session as `failed`. A `progress` event sets the words of a task that goes on, or removes the task without words. Replacing the conversation or unmounting ends voice, telling the host once. A running reply, its calls and its approvals go on when voice ends, and voice goes on when a reply ends.

Implementation: `src/components/chat/chat-controller.ts`, `src/components/chat/chat-controller-voice.ts`, `src/components/chat/chat-voice-actions.ts`, `src/components/chat/chat-voice-engine.ts`, `src/components/chat/chat-voice-store.ts`, `src/components/chat/chat-voice-follow.ts`, `src/components/chat/chat-voice-mailbox.ts`, `src/components/chat/chat-engine.ts`
Verification: `src/components/chat/chat-voice-controller.test.ts`

### UIC-CHAT-12.15 - Spoken turns

A turn being spoken shall show in `voice.turns` until it ends: by pieces (`turn-delta`) or as a whole that may still change (`turn-text`). A `turn-final` makes it one plain text message with the turn's id, `isSpoken` and its author (the reader or the assistant), told once to `onSpokenTurn` for the host to store; a final turn whose id a message already has changes nothing, and `turn-dropped` leaves no message. Turns stand in the order they began, also when they overlap or a transcript comes after its answer. A turn a session left unsaid holds no place once the session ended, so a later session may use its id. Events are written once per frame, and the turns waiting and their text are capped (1,024 turns and tasks, 64 KiB of text per turn), keeping whole characters.

Implementation: `src/components/chat/chat-voice-follow.ts`, `src/components/chat/chat-voice-store.ts`, `src/components/chat/chat-voice-mailbox.ts`
Verification: `src/components/chat/chat-voice-controller.test.ts`, `src/components/chat/chat-voice-mailbox.test.ts`

### UIC-CHAT-12.16 - Spoken requests and typed text

`voice.sendSpoken(id, options)` shall run the send function for a spoken message, without adding it again, once: the reply starts as a typed message's would, with its tool calls, approvals and questions, and the host tells the session its result over its own connection. While a reply runs it steers that reply when the host takes steers, else it waits ahead of the queue, and also while a finished reply waits for the reader; `voice.waitingSpoken()` lists what waits and `voice.cancelSpoken(id)` lets one not run. A typed message goes to the session (`send-text`, with its id, which `sendSpoken` takes) instead of the send function only while the session is live or on standby with `textSteering` available, nothing runs, waits or is queued, and the message is plain text without files, tokens or a quote; it joins the conversation like any sent message. In every other case the send function gets it as before, so one message never starts two answers. What the session reported before the message counts first.

Implementation: `src/components/chat/chat-voice-spoken.ts`, `src/components/chat/chat-engine.ts`, `src/components/chat/chat-turns.ts`
Verification: `src/components/chat/chat-voice-controller.test.ts`

### UIC-CHAT-12.17 - Session details

The controller shall keep what the conversation's replies used in `sessionInfo`, for the composer's Session info menu item ([UIC-CHAT-3.17](#uic-chat-317---session-info-menu-item)). A `model` event names the model that writes the reply and, when the host says, its `provider`: `models` lists each pair once, in the order it first came, and an empty name adds none. A `tokens` event adds the tokens a step consumed to `tokens`: those the model read (`input`), spent thinking (`reasoning`) and wrote (`output`); a count left out, not finite or below 0 adds nothing. Neither event changes the reply. `workMs` is how long the model worked, by the provider clock: from the moment a reply starts to run until it ends, finished, stopped or failed, without the time the host's `waitFor` waits for the reader, which stops the count until every wait of that run is answered; `workingSince` is when the work under way started, so a reader of `sessionInfo` can count it up to now. `setSessionInfo(info)` puts stored details back, the work under way counted on from then, and `setSessionInfo(undefined)` and `resetConversation` start them over. The details reach `props.composer.sessionInfo` only with the `showSessionInfo` option, off by default.

Implementation: `src/components/chat/chat-session-info.ts`, `src/components/chat/chat-run.ts`, `src/components/chat/chat-run-waiters.ts`, `src/components/chat/chat-engine.ts`, `src/components/chat/chat-controller.ts`, `src/components/chat/chat-stream.ts`
Verification: `src/components/chat/chat-session-info.test.tsx`, `e2e/chat.spec.ts`

## UIC-CHAT-13 - Reader responses

### UIC-CHAT-13.1 - Awaited responses

Each approval or question in a controller reply requires a unique request id, including across continuations. A repeated request id fails the stream and rejects outstanding waiters. Emitted requests reserve their IDs for the reply, including when a host update removes a card before a later event or continuation, until the reply itself leaves the conversation while it does not run. Registering a waiter alone does not reserve a request ID. Separate messages may use equal ids. The callbacks take a `ChatRequestTarget` (`{ messageId, partId }`) as their first argument. Only the addressed part changes. Only a response matching the running reply, request id and kind resolves its waiter.

For an `approval-request` or `question` with `await: true`, the stream stays open and `send` awaits `waitFor(id)`. The reader's response (`props.onApprove`, `onDeny`, `onAlwaysAllow`, `onAnswerQuestion`, `onDismissQuestion`) shall be recorded on the part and resolve `waitFor` with `{ type: 'approval', decision, reason? }` or `{ type: 'question', status, answers }`; the reply streams on. Stopping or failing the reply rejects every open `waitFor` with an `AbortError`.

A transport may register `waitFor(id)` before emitting the request. An awaited approval requires a live, unfinished call. If an unresolved awaited part disappears, is deleted or receives a result or decision elsewhere, the controller fails the run, rejects open waiters and holds the queue. For any invalid event, including a duplicate request, it aborts the signal and settles the run before awaiting iterator cleanup. Cleanup cannot change the outcome.

Implementation: `src/components/chat/chat-run.ts`, `src/components/chat/chat-reply.ts`, `src/components/chat/chat-engine.ts`, `src/components/chat/chat-responses.ts`, `src/components/chat/chat-requests.ts`
Verification: `src/components/chat/chat-responses.test.ts`, `src/components/chat/chat-response-fit.test.ts`, `e2e/chat-chat-controller.spec.ts`, `src/components/chat/chat-run.test.ts`

### UIC-CHAT-13.2 - Responses that continue the reply

Without `await`, the turn ends with the part waiting. A response shall be recorded on the part: an approved or always-allowed call runs, a denied one is `denied` with the reason, a card is `answered` with its answers or `dismissed`. Once nothing in the reply waits for the reader any more, `send` shall run again with the updated conversation, which ends with that reply, and stream into the same reply. A response given while the reply still runs continues it once it successfully finishes or its iterator exhausts. Approving before settlement shall pass the same reply and call IDs to `send` with the call still `running` and its approval metadata intact, just as approving after settlement does. The call shall remain running until its result arrives, including while another unanswered request delays continuation. Stop or error shall cancel unfinished calls and start no continuation. A response shall be ignored for a part that does not wait, or that it does not fit (a decision for a question card, answers or a dismissal for an approval request): it changes no part, resolves no `waitFor` and continues no reply, so a later response that fits still does. This holds for awaited parts ([UIC-CHAT-13.1](#uic-chat-131---awaited-responses)) as for parts that continue the reply.

A response to an older reply during another run schedules one continuation for that reply. After the active run succeeds, the controller checks each scheduled reply again in order, skipping missing, deleted and terminated replies. A reply still awaiting another answer remains on hold. Only a reply that still holds a response for a scheduled part can continue. Deleted, failed and cancelled replies accept no further responses or tool grants. Ready continuations precede queued prompts. A new message supersedes outstanding requests holding the queue even if another reply continued in the meantime. Stop or failure cancels scheduled work and marks those replies and their unfinished calls cancelled. Reset discards all scheduled work.

Implementation: `src/components/chat/chat-run.ts`, `src/components/chat/chat-reply.ts`, `src/components/chat/chat-engine.ts`, `src/components/chat/chat-responses.ts`, `src/components/chat/chat-turns.ts`
Verification: `src/components/chat/chat-responses.test.ts`, `src/components/chat/chat-continuations.test.ts`, `src/components/chat/chat-reply.test.ts`, `src/components/chat/chat-response-fit.test.ts`, `e2e/chat-chat-controller.spec.ts`

### UIC-CHAT-13.3 - Always allow

`props.onAlwaysAllow(target)` shall add the call's tool name to the tools the reader always allows, which the controller keeps until `resetConversation` unless the host controls them with `alwaysAllowed`, report the new list through `onAlwaysAllowedChange`, and record the decision `always`. Approving once or always shall first account for buffered events. A tool result invalidates the prompt. Changing the name, target or arguments after an approval request fails the run ([UIC-CHAT-11.3](#uic-chat-113---tool-calls)). The controller never passes the previous decision to the changed call. Later approval requests for an allowed tool run without asking, with `approval.isAutoApproved`: an awaited one resolves `waitFor` with `{ type: 'approval', decision: 'approved', isAutoApproved: true }`, and one that is not awaited continues the reply once it successfully finishes or its iterator exhausts. Successful settlement shall preserve that call's running status and automatic approval metadata for the continuation, even without an explicit `approval.decision`; stop and error shall still cancel it if unfinished.

A request on a new call ID is evaluated independently against the current allowed tools. A host update that changes the inputs of a pending or decided approval is rejected before publication. The affected reply fails with its original operation intact, preventing approval or continuation of the replacement.

Implementation: `src/components/chat/chat-engine.ts`, `src/components/chat/chat-run.ts`, `src/components/chat/chat-stream.ts`, `src/components/chat/chat-responses.ts`, `src/components/chat/chat-requests.ts`
Verification: `src/components/chat/chat-responses.test.ts`, `src/components/chat/chat-stream-coalescing.test.ts`, `src/components/chat/chat-continuations.test.ts`, `e2e/chat-chat-controller.spec.ts`, `src/components/chat/chat-run.test.ts`

### UIC-CHAT-13.4 - Sending dismisses

Sending a message shall dismiss the question cards and deny the approval requests that wait in the controller's reply, resolving their `waitFor` when awaited, without continuing that reply: the reader's message supersedes them, and goes out or waits in the queue. Since nothing then continues that reply, the calls the reader approved in it that are still `pending` or `running` become `cancelled`: at once when the reply has ended, or when it ends otherwise. The same holds whenever a finished reply neither continues nor waits for the reader: its unfinished calls are cancelled before the next queued message goes out.

Implementation: `src/components/chat/chat-engine.ts`, `src/components/chat/chat-dismiss.ts`, `src/components/chat/chat-reply.ts`
Verification: `src/components/chat/chat-responses.test.ts`, `src/components/chat/chat-reply.test.ts`

### UIC-CHAT-13.5 - Parts awaiting the reader

`isAwaitingReader(part)` shall tell whether a part waits for the reader: an approval request without a decision, or a pending question card. A running reply that holds such a part waits for the reader rather than streaming, so a chat should not mark it busy (`aria-busy`) while it does.

Implementation: `src/components/chat/chat-reply.ts`
Verification: `src/components/chat/chat-reply.test.ts`, `e2e/chat-chat-controller.spec.ts`

### UIC-CHAT-13.6 - Answers steer

Answering or dismissing a question card that is not awaited, in the running reply whose host takes steers ([UIC-CHAT-12.9](#uic-chat-129---steering-without-stopping)), shall record the response on the card and hand the steer handler a message at once: by the reader, `isSteer: true`, `replyTo` the reply that holds the card, with the card, answered or dismissed, as its one part. That message joins no transcript, where the card shows the answer, the reply does not split and streams on where it is, and nothing continues the reply for the answer once it ends. Without a handler, for an approval, or for a card in another reply, [UIC-CHAT-13.2](#uic-chat-132---responses-that-continue-the-reply) applies.

Implementation: `src/components/chat/chat-run.ts`, `src/components/chat/chat-steer.ts`
Verification: `src/components/chat/chat-steer-prepare.test.tsx`

## UIC-CHAT-14 - Attachments

### UIC-CHAT-14.1 - Uploads

With `upload`, `props.composer.onAttach(files)` shall add each file to `props.composer.attachments` as `uploading` with progress 0 and call `upload(file, { signal, onProgress })`; progress updates the attachment only until that attempt settles, a resolved upload merges its data and marks it `complete`, and a rejected one, or an `upload` that throws before returning its promise, marks it `error` with the error's message, so the other files of the batch still start and Retry can recover it. `props.composer.onRetryAttachment(id)` uploads a failed file again, and `props.composer.onRemoveAttachment(id)` removes a file and aborts its upload. Without `upload`, these three callbacks are `undefined`.

A successful upload resolves with `ChatUploadResult`, the file metadata that the host supplies. The optional `remoteId` identifies the stored file. The controller owns the local `id`, `status`, `progress` and `error`. Reject the upload to report failure. Before starting each upload, the controller checks that the conversation and file are still current. A reset during one upload stops the rest of that batch. Unmounting aborts every outstanding transfer, including one whose row is gone.

Hiding the controller in React `Activity` shall abort unfinished uploads, mark them as failed and retain the files for explicit Retry. Revealing the controller starts no upload. Completed attachments stay available and need no retained file. Removing an attachment or resetting the conversation discards the corresponding files. Late progress and results from an aborted attempt change nothing.

Implementation: `src/components/chat/chat-uploads.ts`, `src/components/chat/chat-controller.ts`, `src/components/chat/chat-controller-state.ts`, `src/components/attachment/attachment-model.ts`
Verification: `src/components/chat/chat-uploads.test.tsx`, `src/components/chat/chat-controller.test.tsx`

### UIC-CHAT-14.2 - Files on the next message

The next message the reader sends, or queues, shall carry the complete attachments, without their upload status, and take them out of the composer; files still uploading or failed stay for a later message. Uploaded files send a message without text. Reordering, editing and sending a queued message preserve each file’s local `id` and optional `remoteId`. On a queued edit, the controller takes only the completed uploads in the saved operation, preserving the other draft files.

Implementation: `src/components/chat/chat-uploads.ts`, `src/components/chat/chat-engine.ts`
Verification: `src/components/chat/chat-uploads.test.tsx`

### UIC-CHAT-14.3 - Image previews while uploading

An image file attached, pasted or dropped (`image/*`) shall show at once as its thumbnail, while it uploads: the controller gives its attachment a `thumbnailUrl` from an object URL of the file, where the page offers object URLs. A `thumbnailUrl` in the upload's result replaces it and releases the object URL; without one the local thumbnail stays, and the sent or queued message keeps showing it. Removing the file before it is sent, removing the queued message that holds it, resetting the conversation or unmounting the controller's component releases the object URLs of the files not sent yet; a component that was only hidden (React's `Activity`) shows them through new ones. A sent message keeps its object URLs for the life of the page.

Implementation: `src/components/chat/chat-uploads.ts`, `src/components/chat/chat-engine.ts`
Verification: `src/components/chat/chat-uploads.test.tsx`, `e2e/chat-chat-controller.spec.ts`

## UIC-CHAT-15 - Integration

### UIC-CHAT-15.1 - Chat props

Spread `controller.props` into `Chat`. The controller supplies `messages`, `sessionKey`, `showUpdates`, `canRetry`, `onRetry`, `onApprove`, `onDeny`, `onAlwaysAllow`, `onAnswerQuestion`, `onDismissQuestion` and `composer`. The target of a response identifies the message and part.

The nested `composer` supplies `isPending`, `onSend`, `onSendNow`, `onSteer`, `onStop`, `queue`, `onQueueChange`, `onQueuedEditChange`, `history`, `attachments`, `onAttach`, `onRemoveAttachment` and `onRetryAttachment`. The callbacks keep their identity across renders within the conversation. On reset the session key changes and all callbacks saved from the previous props expire, including composer and upload actions. An old `canRetry` returns false. Direct controller methods such as `controller.send` continue to operate on the current conversation. The controller retains the props object while the state is unchanged.

Implementation: `src/components/chat/chat-controller.ts`
Verification: `src/components/chat/chat-controller.test.tsx`, `e2e/chat-chat-controller.spec.ts`, `src/components/chat/chat-session.test.tsx`

### UIC-CHAT-15.2 - Stream adapters

An AG-UI-style event stream and an AI SDK-style UI message stream shall each map onto the stream events in a few lines (examples in the lab, not exports).

Implementation: `labs/src/chat-controller-adapters.ts`
Verification: `labs/src/chat-controller-adapters.test.ts`

### UIC-CHAT-15.3 - Replacing the conversation

`updateMessages(update)` shall edit the conversation as it stands, such as to add a reaction or a page of older messages. The running reply, queue and uploads carry on unless an update invalidates an unresolved awaited request ([UIC-CHAT-13.1](#uic-chat-131---awaited-responses)).

`resetConversation(messages)` shall replace the conversation (empty by default), such as to clear it or to load another one, and drop at once everything the old conversation owned: the running reply's signal aborts and its waiters reject, and nothing it streams, settles or continues later reaches the controller; the queue and its edit are cleared, so a reused queue id in the new conversation is available to send or steer; the composer's files are removed and their uploads aborted, so no late upload result returns; and the retry record is cleared, so a retry runs the new conversation's failed turn from scratch. Callbacks kept from the old conversation's approvals and questions do nothing even if both ids recur. Reset clears the controller's own tool grants. The host retains control of `alwaysAllowed` when supplied.

Every reset changes `props.sessionKey` even when all message and part IDs repeat. Updating messages in place keeps the session key. A no-op update preserves the state and sends no notification. Stop settles the old reply before notifying abort listeners. If a listener resets the conversation, an interrupted Send now or Steer cannot send into the replacement. Commands from synchronous abort listeners during reset are ignored until the reset finishes.

Implementation: `src/components/chat/chat-engine.ts`, `src/components/chat/chat-run.ts`, `src/components/chat/chat-uploads.ts`, `src/components/chat/chat-requests.ts`
Verification: `src/components/chat/chat-controller.test.tsx`, `src/components/chat/chat-uploads.test.tsx`, `e2e/chat-chat-controller.spec.ts`, `src/components/chat/chat-run.test.ts`, `src/components/chat/chat-session.test.tsx`

## Markup

`useChatController` renders nothing: the chat it feeds carries the hooks of its own components.

## Chat List

`ChatList` lists conversations to open: an optional New chat row, search field and heading, one row per conversation and an optional Load more row. A row shows its title and only what else the conversation gives: an icon, avatar or participants at its start, the time and text of its last message, a muted mark, the host's status mark, what a participant is doing (typing or working) and an unread count. A chat history passes titles alone; a list of people's conversations adds avatars, last messages and counts. One conversation is selected at a time. Rows hold no controls: the host's commands for a conversation live in its context menu ([UIC-CHAT-17](#uic-chat-17---row-menus)). The rows are a React Aria grid list, which keeps the list one tab stop and moves between rows with the arrow keys.

## UIC-CHAT-16 - List

### UIC-CHAT-16.1 - Parts

`ChatList` shall render a `ui-chat-list` root holding, given `onNew` or `showSearch`, a header (`ui-chat-list__header`) with, given `onNew`, a New chat button (`ui-chat-list__new`) and below it, given `showSearch`, a [Search Field](SEARCH-FIELD.md) (`ui-chat-list__search`); then a body (`ui-chat-list__body`) holding, given a `heading`, the heading (`ui-chat-list__heading`), a React Aria grid list (`ui-chat-list__list`, `role="grid"`) and, given `onLoadMore`, the Load more row ([UIC-CHAT-16.11](#uic-chat-1611---load-more)). The grid list is named by `aria-label`, `aria-labelledby`, else the heading, else the provider string `conversations`, and holds one row (`ui-chat-list__conversation`, `role="row"`) per conversation in the order of `conversations`; above 100 rows only those in view are in the document ([UIC-CHAT-16.13](#uic-chat-1613---long-lists)).

Implementation: `src/components/chat/chat-list.tsx`, `src/components/chat/chat-list-row.tsx`, `src/core/strings/chat-list.ts`
Verification: `src/components/chat/chat-list.test.tsx`, `e2e/chat-chat-list.spec.ts`

### UIC-CHAT-16.2 - Rows

Each row shall show, in order: given an `avatar`, participants or an `icon`, a decorative start (`ui-chat-list__avatar`, hidden from assistive technology): the conversation's `avatar`, else its one participant as an [Avatar](AVATAR.md) with their `presence` as its status, else its participants as an [Avatar Group](AVATAR-GROUP.md) of two and a count, else its `icon`; a conversation with none of them has no start; the title (`ui-chat-list__title`); given `time`, an [Attribution](ATTRIBUTION.md) without a person or a tooltip, read against `getNow` (the provider's clock by default) with `fallbackAfterDays` (7 by default) in `timeZone` (`ui-chat-list__time`), the same reading the row's name gives; given `lastMessage`, the last message on one line (`ui-chat-list__preview`); for a muted conversation the `bell-slash` glyph named by the provider string `conversationMuted` (`ui-chat-list__muted`); given a `status`, its `icon` named by its `label` (`ui-chat-list__status`), a mark whose meaning the host chooses, such as the `history` glyph for a conversation with earlier versions; given an `activity`, the words for what a participant is doing right now (such as "Typing" or "Working"), three dots (`ui-chat-list__activity`, each `ui-chat-list__activity-dot`, hidden from assistive technology) that the reference stylesheet pulses in turn and holds still under reduced motion; above zero unread messages, a count [Badge](BADGE.md) capped at 99 (`ui-chat-list__unread`) named by `unreadMessages(count)`. A row carries `data-unread` while it has unread messages and `data-muted` while it is muted. Collection-item identity and value metadata shall not leak onto its timestamp or other descendant elements. The reference stylesheet keeps the unread count of a row without a last message on its one line. `ChatList` shall be memoized: a parent render with props that are each the same value as before (`conversations` and the callbacks keep their identity; an array changed in place counts as changed) draws no row, and replacing one conversation object draws only its row again.

Implementation: `src/components/chat/chat-list-row.tsx`, `src/core/glyphs.tsx`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-list.test.tsx`, `e2e/chat-chat-list.spec.ts`, `src/components/chat/chat-list-renders.test.tsx`

### UIC-CHAT-16.3 - Row names

A row shall be named by the provider string `conversationLabel` from its title, the presence of its one participant in words (unless it has its own `avatar`): their `presenceLabel`, or the provider's `presenceStatus` string for their `presence`, its unread count, whether it is muted, its `status` label, its `activity` and its time as the row shows it, followed by its last message; the name follows a last message that comes, changes or goes. Typing the first letters of a title moves to that row. The time reads as the row shows it ([UIC-RELATIVE-TIME-2.3](RELATIVE-TIME.md)): the stable absolute text on the server and while hydrating, written with runtime-independent spaces ([UIC-INTL-FORMAT-1.3](INTL-FORMAT.md)), then the words against `getNow` (the provider's clock by default) in the reader's time zone, renamed on the shared clock when they change.

Implementation: `src/components/chat/chat-list-row.tsx`, `src/core/strings/chat-list.ts`, `src/components/chat/chat-list.tsx`, `src/core/clock.ts`
Verification: `src/components/chat/chat-list.test.tsx`, `e2e/chat-chat-list.spec.ts`, `src/components/chat/chat-list-server.test.tsx`

### UIC-CHAT-16.4 - Selection

One conversation shall be selected at a time (`aria-selected`, `data-selected`): a press, Enter or Space on a row selects it and calls `onSelectionChange` with its id, and pressing the selected row keeps it selected. `selectedKey` controls the selection (`null` for none); left out, the list keeps the reader's choice, and a list whose host stops passing `selectedKey` keeps the selection it showed ([UIC-COMPOSITION-5.1](COMPOSITION.md#uic-composition-51---controllable-values)).

Implementation: `src/components/chat/chat-list.tsx`, `src/components/chat/use-conversation-selection.ts`
Verification: `src/components/chat/chat-list.test.tsx`, `e2e/chat-chat-list.spec.ts`

### UIC-CHAT-16.5 - Keyboard

The grid list shall be one stop in the Tab sequence, entering on the selected or last focused row. Up and Down move focus between rows without selecting, Home and End move to the first and last row, and Page Up and Page Down move by a page.

Implementation: `src/components/chat/chat-list.tsx`
Verification: `src/components/chat/chat-list.test.tsx`, `e2e/chat-chat-list.spec.ts`

### UIC-CHAT-16.6 - Search

Given `showSearch`, the list shall show a search field named and hinted by the provider string `searchConversations`; without it, the list has no search and filters nothing, whatever the field held when it went. Without `onSearchChange`, the list keeps the conversations whose title and last message together hold every word of the search text, in any order, ignoring case and accents, and marks the matching text ([Text Match](TEXT-MATCH.md)). With `onSearchChange`, it reports each change, shows `conversations` as given and still marks the matching text. Enter in the field never submits a form around the list. Replacing entries in the same array refreshes the visible rows and their actions in both modes.

Implementation: `src/components/chat/chat-list.tsx`, `src/components/chat/chat-list-row.tsx`, `src/components/chat/chat-list-parts.tsx`
Verification: `src/components/chat/chat-list.test.tsx`, `e2e/chat-chat-list.spec.ts`

### UIC-CHAT-16.7 - New chat

The New chat button shall show the `plus` glyph and the provider string `newChat`, and call `onNew` when pressed.

Implementation: `src/components/chat/chat-list-parts.tsx`
Verification: `src/components/chat/chat-list.test.tsx`

### UIC-CHAT-16.8 - Loading

While `loadingState` is `loading`, the root shall carry `data-loading` and `data-loading-rows`, and nothing in the list is marked busy (`aria-busy`), since the rows are replaced and a busy ancestor would hold back the status; six placeholder rows (`ui-chat-list__skeleton`, hidden from assistive technology) stand in for the rows, no Load more row shows, with a status reading the provider string `loadingConversations`. A placeholder row is shaped by `loadingRows` like the rows it stands for: `titles` (the default) a line of [Skeleton](SKELETON.md) text (`ui-chat-list__skeleton-text`); `icons` a rectangle skeleton (`ui-chat-list__skeleton-start`) before that line; `avatars` a circle skeleton before two lines, a title and a last message. The reference stylesheet gives the placeholder rows a row's height and titles of different lengths.

Implementation: `src/components/chat/chat-list.tsx`, `src/components/chat/chat-list-parts.tsx`, `src/core/strings/chat-list.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-list.test.tsx`, `e2e/chat-chat-list.spec.ts`

### UIC-CHAT-16.9 - Empty

A list without rows that is not loading shall show `ui-chat-list__empty` inside the grid list: the provider string `noMatchingConversations` while the search text is not blank, otherwise `emptyState` or, by default, an [Empty State](EMPTY-STATE.md) reading the provider string `noConversations`. A hidden status (`role="status"`) outside the grid says `noMatchingConversations` once as a search empties the list, since focus stays in the search field.

Implementation: `src/components/chat/chat-list-parts.tsx`
Verification: `src/components/chat/chat-list.test.tsx`, `e2e/chat-chat-list.spec.ts`

### UIC-CHAT-16.10 - Hooks and caller attributes

`ChatList` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes and `id` to its root; its labelling props name the grid list.

Implementation: `src/components/chat/chat-list.tsx`
Verification: `src/components/chat/chat-list.test.tsx`

### UIC-CHAT-16.11 - Load more

Given `onLoadMore`, and while not loading, a [Load More](LOAD-MORE.md) row (`ui-chat-list__load-more`, a `ghost` button reading the provider string `loadMore`) shall follow the rows and call `onLoadMore` when pressed, pending until its returned promise settles, including a promise from another window (a rejection or throw goes to `onLoadMoreError` once, or is rethrown without that callback); the root carries `data-has-more` meanwhile. While the next conversations load, given by `loadingState="loadingMore"` or while that promise is unsettled, and not `loadingState="loading"`, the root carries `data-loading-more` and `data-loading-rows`, two placeholder rows shaped by `loadingRows` follow the rows, the Load more row is pending, reading the provider string `loading` beside its spinner, which is named by `loadingMoreConversations`, and a status reads `loadingMoreConversations`; the Load more row stays where it is, so focus on it is kept. With `showEdgeFades` enabled, the root carries `data-edge-fades` and the reference stylesheet fades the last two rows toward the Load more row. Fades are off by default. The host leaves `onLoadMore` out once nothing is left to load; when the Load more row leaves while it holds focus, focus moves to the row that was listed last when it was pressed (else the last row, else the grid), so a keyboard reader carries on where the new rows start.

Implementation: `src/components/chat/chat-list.tsx`, `src/components/chat/chat-list-load-more.tsx`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-list.test.tsx`, `e2e/chat-chat-list.spec.ts`

### UIC-CHAT-16.12 - Heading

Given a `heading`, the list shall show it above the rows (`ui-chat-list__heading`) and name the grid list by it (`aria-labelledby`), unless `aria-label` or `aria-labelledby` names the list.

Implementation: `src/components/chat/chat-list.tsx`, `src/components/chat/chat-list-parts.tsx`
Verification: `src/components/chat/chat-list.test.tsx`, `e2e/chat-chat-list.spec.ts`

### UIC-CHAT-16.13 - Long lists

A list that shows more than 100 conversations, counted after the search, shall virtualize by itself ([automatic virtualization](TABLE.md#uic-table-73---virtualization), the threshold every collection shares): only the rows in view of the body, plus a small buffer, are in the document (React Aria `Virtualizer` with its list layout), so the browser's own find reaches those rows only. The list publishes `data-virtualized` and measures its rows, so each keeps the height the stylesheet gives it; the body scrolls the heading, the rows and Load more together, as in a short list. Every row stays within reach: the arrow keys, Home, End, Page Up, Page Down and typeahead move to any conversation and bring it into view, Tab enters on the selected row wherever it is, `aria-rowindex` tells each row's place, and the focused row, or the one whose menu is open, stays in the document while it is scrolled out of view. Crossing the threshold keeps the selection, the focused row and the row at the top of the view, including a scroll the press that crossed it made just before (focusing Load more scrolls it into view before the browser reports the scroll); while a row's menu is open the list keeps the rows it has, and follows its count once the menu closes. On the server and while hydrating, a list above the threshold draws its first 20 rows.

Implementation: `src/components/chat/chat-list.tsx`, `src/components/chat/chat-list-grid.tsx`, `src/utils/use-list-virtualization.ts`, `src/utils/measured-list-virtualizer.tsx`, `src/utils/use-carried-scroll.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-list-virtualization.test.tsx`, `e2e/chat-chat-list.spec.ts`

## UIC-CHAT-17 - Row menus

### UIC-CHAT-17.1 - Opening a row's menu

With `renderContextMenu`, every row offers a menu by default. The optional `hasContextMenu(conversation)` predicate decides which rows offer one. The list calls `renderContextMenu(conversation)` only for the active row while the menu is open. It must return a menu element. A secondary click or a long touch on an eligible row shall open a [Context Menu](CONTEXT-MENU.md) at the pointer, and the Context Menu key or Shift+F10 with focus on the row or a control inside it (not a text control) shall open it below the row, showing the `Menu` that `renderContextMenu` returns for that row's conversation and named by the provider string `conversationMenu` with its title. A pointer that opens the menu first moves focus to the row, without selecting it, and focus returns to the row when the menu closes, whether by an action, Escape or a press outside. While the menu is open for a row, the row carries `data-menu-open`. The list opens one menu at a time: opening it for another row moves it there. The list itself handles the keys for its rows, so the host needs no event handlers of its own.

Implementation: `src/components/chat/chat-list.tsx`, `src/components/chat/chat-list-menu.ts`, `src/components/chat/chat-list-row.tsx`, `src/core/strings/chat-list.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-list-menu.test.tsx`, `e2e/chat-chat-list.spec.ts`

### UIC-CHAT-17.2 - Rows without a menu

A row for which `hasContextMenu` returns false and every row without `renderContextMenu` shall leave the browser's own menu and keys alone. When the row disappears or becomes ineligible, its open menu closes and no command can run. This includes `loadingState="loading"` while the host retains the old conversations. With `loadingState="loadingMore"` the existing rows and commands remain available.

Implementation: `src/components/chat/chat-list.tsx`, `src/components/chat/chat-list-menu.ts`
Verification: `src/components/chat/chat-list-menu.test.tsx`

## Chat Message Actions

`ChatMessageActions` is the action bar for a [Chat Transcript](CHAT-TRANSCRIPT.md) message's `actions`: a toolbar of the commands whose callbacks the host gives (Copy, a good or bad rating, Reply, React, Edit and Delete), with the feedback details, the [Emoji Picker](EMOJI-PICKER.md) and the delete confirmation ([Dialog](DIALOG.md)) those commands open. `ChatMessageActionsMenu` offers the same commands in a [Context Menu](CONTEXT-MENU.md) on a secondary click or long press on the message, and hands the message the bar, so both share one state. Which commands suit a message (ratings for an assistant's reply, Edit and Delete for the reader's own message) is the host's choice; the library shows what it is given.

## UIC-CHAT-18 - Action bar

### UIC-CHAT-18.1 - Commands

`ChatMessageActions` shall render a React Aria `toolbar` (`ui-chat-message-actions`) named by `aria-label`, `aria-labelledby` or else the provider string `messageActions`, holding small ghost icon-only [Buttons](BUTTON.md) in this order, each only when its value or callback is given: Copy (`copyText`, `ui-chat-message-actions__copy`, named `copy`), Good response and Bad response (`onFeedback`, both `ui-chat-message-actions__rating`, named `goodResponse` and `badResponse`), Reply (`onReply`, `ui-chat-message-actions__reply`, named `reply`), React (`onReact`, `ui-chat-message-actions__react`, named `addReaction`), Edit (`onEdit`, `ui-chat-message-actions__edit`, named `edit`) and Delete (`onDelete`, `ui-chat-message-actions__delete`, named `delete`). Without any command it renders nothing.

Implementation: `src/components/chat/chat-message-actions.tsx`, `src/components/chat/message-actions-bar.tsx`, `src/components/chat/message-commands.ts`, `src/core/strings/chat-actions.ts`, `src/core/glyphs.tsx`
Verification: `src/components/chat/chat-message-actions.test.tsx`, `e2e/chat-chat-message-actions.spec.ts`

### UIC-CHAT-18.2 - Keyboard

The toolbar shall be one stop in the Tab sequence: Left and Right arrows (reversed right to left) move focus between its commands without wrapping, Tab and Shift+Tab leave it, and coming back by Tab focuses the command focused last. A press focuses and runs the command under the pointer, whichever had focus before.

Implementation: `src/components/chat/message-actions-bar.tsx`
Verification: `src/components/chat/chat-message-actions.test.tsx`, `e2e/chat-chat-message-actions.spec.ts`

### UIC-CHAT-18.3 - Copy

Copy shall put `copyText` on the clipboard, exactly as given, through the library's copy support (the asynchronous Clipboard API, then a selection copy). Once the text reached the clipboard it calls `onCopy`. For two seconds the button shows the `check` glyph (the `error` glyph when the copy failed) and the toolbar carries `data-copied` after a copy, and a polite status (`ui-chat-message-actions__status`) reads the provider string `copied` or `copyFailed`; a repeated outcome is read again. Of quick presses only the latest copy is announced: an earlier copy that settles after it changes nothing in the status.

Implementation: `src/components/chat/message-actions-bar.tsx`, `src/components/chat/message-commands.ts`
Verification: `src/components/chat/chat-message-actions.test.tsx`, `e2e/chat-chat-message-actions.spec.ts`

### UIC-CHAT-18.4 - Hooks and caller attributes

`ChatMessageActions` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes and `id` to the toolbar.

Implementation: `src/components/chat/message-actions-bar.tsx`
Verification: `src/components/chat/chat-message-actions.test.tsx`

## UIC-CHAT-19 - Feedback

### UIC-CHAT-19.1 - Ratings

The rating buttons shall be toggle buttons (`aria-pressed`) carrying `data-rating` (`up` or `down`) that show the current rating: `feedback` when the host controls it (`null` for none), otherwise the rating the actions keep from the reader's choices, starting with none.

Implementation: `src/components/chat/message-actions-bar.tsx`, `src/components/chat/message-commands.ts`
Verification: `src/components/chat/chat-message-actions.test.tsx`

### UIC-CHAT-19.2 - Rating at once

Without `feedbackReasons`, choosing a rating shall call `onFeedback({ rating, reasons: [] })` at once.

Implementation: `src/components/chat/message-commands.ts`
Verification: `src/components/chat/chat-message-actions.test.tsx`

### UIC-CHAT-19.3 - Feedback details

With `feedbackReasons` (even empty), the rating buttons shall have `aria-haspopup="dialog"` and `aria-expanded`, and choosing a rating shall show it as chosen and open a [Popover](POPOVER.md) (`ui-chat-message-actions__feedback`) placed against the button and titled by the provider string `feedbackDetails(rating)`. It holds the reasons, when there are any, as toggle chip buttons (`ui-chat-message-actions__reason`) in a group (`ui-chat-message-actions__reasons`) named `feedbackReasons`; a multi-line text field for an optional comment (`ui-chat-message-actions__comment`) labelled `feedbackComment`; and Skip and Submit (`skip` and `submitFeedback`) in `ui-chat-message-actions__feedback-actions`. Submit calls `onFeedback` once with the rating, the chosen reasons in the order of `feedbackReasons` and the trimmed comment (left out when blank). Skip, Escape or a press outside calls it with the rating and no reasons. The popover then closes and focus returns to the rating button.

Implementation: `src/components/chat/message-command-overlays.tsx`, `src/components/chat/feedback-form.tsx`, `src/components/chat/message-commands.ts`
Verification: `src/components/chat/chat-message-actions.test.tsx`, `e2e/chat-chat-message-actions.spec.ts`

### UIC-CHAT-19.4 - Clearing a rating

Choosing the rating already shown shall clear it: `onFeedback({ rating: null, reasons: [] })`, without details.

Implementation: `src/components/chat/message-commands.ts`
Verification: `src/components/chat/chat-message-actions.test.tsx`, `e2e/chat-chat-message-actions.spec.ts`

## UIC-CHAT-20 - Reply, React, Edit and Delete

### UIC-CHAT-20.1 - Reply and Edit

Reply and Edit shall call `onReply` and `onEdit`.

Implementation: `src/components/chat/message-actions-bar.tsx`
Verification: `src/components/chat/chat-message-actions.test.tsx`

### UIC-CHAT-20.2 - React

React shall open an `EmojiPicker` in a popover (`ui-chat-message-actions__emoji-popover`) placed against the button, with focus in its search field and the given `customEmoji`, `recentEmoji`, `onRecentEmojiChange` and `loadEmoji`. Choosing an emoji calls `onReact` with its glyph in the chosen skin tone, or `:shortcode:` for a custom emoji, and closes the picker; Escape or a press outside closes it. Focus returns to the button.

Implementation: `src/components/chat/message-command-overlays.tsx`
Verification: `src/components/chat/chat-message-actions.test.tsx`, `e2e/chat-chat-message-actions.spec.ts`

### UIC-CHAT-20.3 - Delete

Delete shall open a [Dialog](DIALOG.md) alert dialog with the `danger` tone, titled `deleteMessage`, described by `deleteMessageDescription`, whose confirm action is named `delete`. Confirming runs `onDelete`, pending while a returned promise settles; Cancel or Escape closes it without deleting. Focus returns to the button.

Implementation: `src/components/chat/message-command-overlays.tsx`
Verification: `src/components/chat/chat-message-actions.test.tsx`, `e2e/chat-chat-message-actions.spec.ts`

### UIC-CHAT-20.4 - Open overlays

The buttons that open an overlay shall have `aria-haspopup="dialog"` and `aria-expanded`, and while an overlay is open the toolbar carries `data-open`, so a stylesheet that shows the bar on hover or focus keeps it while the reader works in the overlay. Keys, secondary clicks and presses in the overlays stop at the bar, so they never reach the message around it (React passes events from portals up the component tree). An open overlay whose command goes (`onFeedback` or `feedbackReasons`, `onReact`, `onDelete`) closes for good: the pending rating is dropped, the toolbar drops `data-open`, and the command coming back does not reopen it.

Implementation: `src/components/chat/message-actions-bar.tsx`, `src/components/chat/message-command-overlays.tsx`, `src/components/chat/message-commands.ts`
Verification: `src/components/chat/chat-message-actions.test.tsx`, `e2e/chat-chat-message-actions.spec.ts`

## UIC-CHAT-21 - Context menu

### UIC-CHAT-21.1 - Menu

`ChatMessageActionsMenu` shall call its `children` with the action bar of its commands (`null` without commands) and make the element it returns a `ContextMenuTrigger` target ([UIC-CONTEXT-MENU-1](CONTEXT-MENU.md#uic-context-menu-1---context-menu-trigger)): a secondary click, a long touch, the Context Menu key or Shift+F10 opens a `Menu` named by `aria-label` or else `messageActions`, holding the commands the bar shows, in its order: Copy, a section named `messageFeedback` with Good response and Bad response as checkable items, Reply, Add reaction, Edit, and Delete with the `danger` tone. A secondary click on a text control inside the message keeps the browser's menu, and without commands there is no menu. The target keeps its own ref, and `className`, `id` and caller `data-*` attributes reach the menu's popover. Each command draws the glyph its bar button draws; `menuIcons` sets the menu's icons by command (`copy`, `up`, `down`, `reply`, `react`, `edit`, `delete`, [UIC-MENU-6.1](MENU.md#uic-menu-61---action-icon-maps)), `null` leaving a command without one, while the bar keeps its own glyphs, which name its buttons. The rating items keep their checks beside their icons.

Implementation: `src/components/chat/chat-message-actions-menu.tsx`
Verification: `src/components/chat/chat-message-actions-menu.test.tsx`, `e2e/chat-chat-message-actions.spec.ts`

### UIC-CHAT-21.2 - Shared state

The menu and the bar it hands out shall share one state. Copy from the menu copies `copyText` and the bar shows and announces the outcome; the checked rating is the rating shown; choosing a rating acts as in the bar, with the feedback details placed against the message, and choosing the checked rating clears it; Add reaction and Delete open the emoji picker and the confirmation placed against the message, while the bar carries `data-open`. Focus returns to the message when they close.

Implementation: `src/components/chat/chat-message-actions-menu.tsx`, `src/components/chat/message-commands.ts`
Verification: `src/components/chat/chat-message-actions-menu.test.tsx`, `e2e/chat-chat-message-actions.spec.ts`

## Chat Model Picker

`ChatModelPicker` is a compact composer control that shows the model the reader's messages go to and, when that model takes one, its reasoning effort, and opens a menu to choose them. The menu lists the models, each with its description, optional chips and, for an unavailable model, the reason; the efforts the chosen model takes, as items or along a slider; and the less used models in a More models submenu, in the order the caller sets. Its sections are titled (`sections`) or, as in many assistant apps, the common models come alone with Effort and More models items that open submenus (`submenus`). Info text can lead each part. It builds on [Button](BUTTON.md), [Meta Line](META-LINE.md), [Badge](BADGE.md), React Aria's `Slider` and the [Menu](MENU.md) family (`MenuTrigger`, `MenuPopover`, `Menu`, `MenuSection`, `SubmenuTrigger`, `MenuItem`). The caller lists the models and efforts and reads the choice, controlled or not; a host places it among a [Message Composer](MESSAGE-COMPOSER.md)'s controls, or [Chat](CHAT.md)'s `composerEndControls`.

## UIC-CHAT-22 - Trigger

### UIC-CHAT-22.1 - Entry point

`ChatModelPicker` and its types (`ChatModelPickerProps`, `ChatModelOption`, `ChatEffortOption`, `ChatModelChip`, `ChatModelGroup`, `ChatModelMenuStyle`, `ChatEffortDisplay`, `ChatModelPickerPart`) shall be exported from the package root and from `@flamboyantengineer/ui-components/chat-model-picker`. It loads no ProseMirror module, so the root stays free of the optional editor peers.

Implementation: `src/components/chat/model-picker.ts`, `src/index.ts`
Verification: `src/components/chat/chat-model-picker.test.tsx`

### UIC-CHAT-22.2 - Trigger

`ChatModelPicker` shall render one small `ghost` [Button](BUTTON.md) carrying the `ui-chat-model-picker` root, starting with the current model's `icon` when it has one and ending with a `chevron-down` glyph. Its label is a [Meta Line](META-LINE.md) of the current model's `label` (`ui-chat-model-picker__model`) and, while the model takes an effort, the current effort's `label` (`ui-chat-model-picker__effort`), as in "Balanced · High". The root publishes `data-has-effort` while the model takes an effort and `data-menu-style` (`sections` or `submenus`). The button is named by the provider string `chatModelTrigger` from the model's and the effort's labels ("Model: Balanced, High effort", or "Model: Classic" without an effort), which holds the labels in the order the trigger shows them so that its name contains its visible text, and reports the menu in `aria-haspopup` and `aria-expanded`. Without models it renders nothing.

Implementation: `src/components/chat/chat-model-picker.tsx`, `src/core/strings/chat-model-picker.ts`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

### UIC-CHAT-22.3 - Disabled

With `isDisabled`, or inside a disabled composer, the trigger shall be disabled (`data-disabled`) and the menu shall not open. Disabled on its own the trigger stays focusable (`aria-disabled`), as the composer's send button does, while a disabled composer disables it natively with its other controls. Becoming disabled closes an open menu, and its models and efforts choose nothing meanwhile; focus returns to a trigger disabled on its own. Enabled again, the picker leaves the menu closed.

Implementation: `src/components/chat/chat-model-picker.tsx`
Verification: `src/components/chat/chat-model-picker.test.tsx`

### UIC-CHAT-22.4 - Hooks, strings and caller attributes

`ChatModelPicker` shall carry the hooks below, append the caller's `className` and forward `id` and caller `data-*` attributes to its root. Its strings come from the provider (`src/core/strings/chat-model-picker.ts`).

Implementation: `src/components/chat/chat-model-picker.tsx`, `src/core/strings/chat-model-picker.ts`
Verification: `src/components/chat/chat-model-picker.test.tsx`

### UIC-CHAT-22.5 - In a composer

Among a composer's controls ([UIC-MESSAGE-COMPOSER-6](MESSAGE-COMPOSER.md#uic-message-composer-6---controls)), the trigger shall be disabled while the composer is, as well as with its own `isDisabled`. While the composer is compact ([UIC-MESSAGE-COMPOSER-6.4](MESSAGE-COMPOSER.md#uic-message-composer-64---compact-row)), the root publishes `data-compact` and the trigger is an icon-only button showing the current model's `icon`, else the `sparkles` glyph, named and hinted by the same `chatModelTrigger` text.

Implementation: `src/components/chat/chat-model-picker.tsx`, `src/core/glyphs.tsx`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/message-composer-controls.spec.ts`

## UIC-CHAT-23 - Menu

### UIC-CHAT-23.1 - Sections

Pressing the trigger shall open a menu (`ui-chat-model-picker__menu`, also `ui-menu`) in a [Menu Popover](MENU.md#uic-menu-43---popover) above the trigger's start, flipping below when there is no room, and labelled by the trigger. The menu publishes `data-menu-style`. With `menuStyle="sections"` (the default) it holds a section titled by the provider string `chatModel` with one item per model of `models` in the `common` group (every model without a `group`), in order; then, only while the current model takes an effort and `effortDisplay` is `menu` (the default), a section titled `chatEffort` with one item per effort it takes; then, only while some model is in the `more` group, a More models item ([UIC-CHAT-23.5](#uic-chat-235---submenus-style)). Each section is a single selection whose current choice is checked. A part with nothing to show is left out.

Implementation: `src/components/chat/chat-model-picker.tsx`, `src/components/chat/chat-model-menu.tsx`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

### UIC-CHAT-23.2 - Models

Each model's item shall show its `icon` when it has one, its `label` followed by one small [Badge](BADGE.md) per entry of its `chips` (`ui-chat-model-picker__chip`, the chip's `tone`, `neutral` by default, and its `icon` before the text), its `description` after them and its `shortcut` chord, a key the host binds to the model, at the row's end; the label is its type-to-select text and the chips join the item's name. A model with `isDisabled` is unavailable: its item shows its `disabledReason` in place of its description (its description without a reason), stays reachable by keyboard with `aria-disabled="true"` and `data-disabled` so the reason can be read ([UIC-MENU-2.6](MENU.md#uic-menu-26---focusable-disabled-items)), and cannot be chosen: a press, Enter or Space changes nothing, reports nothing and leaves the menu open.

Implementation: `src/components/chat/chat-model-picker.tsx`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

### UIC-CHAT-23.3 - Efforts

The efforts a model takes shall be those of `efforts` its own `efforts` ids name, in the order of `efforts`: every one when the model leaves `efforts` undefined, none when its list is empty, and none for any model when the picker has no `efforts`. Each effort's item shows its `label` followed by its `chips`, as a model's, and its `description`; the label is its type-to-select text.

Implementation: `src/components/chat/chat-model-picker.tsx`, `src/components/chat/use-chat-model-choice.ts`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

### UIC-CHAT-23.4 - Choosing and keyboard

Choosing an available model or an effort, by pointer, Enter or Space, shall report it ([UIC-CHAT-24](#uic-chat-24---state)) and close the menu, returning focus to the trigger. Enter, Space or Arrow Down on the trigger open the menu with focus on its first item and Arrow Up on its last; Arrow keys, Home and End move between items across both sections, typing moves to the item whose label starts with the typed characters, and Escape closes the menu and returns focus to the trigger (React Aria).

Implementation: `src/components/chat/chat-model-picker.tsx`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

### UIC-CHAT-23.5 - Submenus style

With `menuStyle="submenus"` the common models' section shall be untitled (named by `chatModel`), and the efforts, while the current model takes one and `effortDisplay` is `menu`, shall be an Effort item (named by `chatEffort`, the current effort's label at its end in `ui-menu-item__trailing`) that opens a submenu (`ui-chat-model-picker__submenu`, also `ui-menu`) holding the efforts' single selection. The menu and its submenus publish the style in `data-menu-style`; the reference sheet draws the check at the end of the rows in the `submenus` style, so every label starts at the same place. In both styles the models of the `more` group are a More models item (named by the provider string `chatMoreModels`, with the current model's label at its end while the current model is one of them) that opens a submenu with their single selection, each item drawn as in [UIC-CHAT-23.2](#uic-chat-232---models). The submenus open as [UIC-MENU-4.5](MENU.md#uic-menu-45---submenus) says; choosing in one reports the choice and closes the whole menu, and their items choose nothing while the picker is disabled. In the `submenus` style a separator stands between the parts drawn.

Implementation: `src/components/chat/chat-model-menu.tsx`, `src/core/strings/chat-model-picker.ts`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

### UIC-CHAT-23.6 - Order

`order` shall set the order of the menu's parts, `models` (the common models), `effort` (the efforts, their Effort item or the slider) and `more` (the More models item), in both styles. Each part is drawn once, at its first place in `order`, and the parts `order` leaves out follow in their default order, `models`, `effort`, `more`.

Implementation: `src/components/chat/chat-model-menu.tsx`
Verification: `src/components/chat/chat-model-picker.test.tsx`

### UIC-CHAT-23.7 - Effort slider

With `effortDisplay="slider"`, while the current model takes an effort, the efforts shall be a slider (`ui-chat-model-picker__slider`, React Aria's `Slider`) in the menu's popover instead of menu items: above the menu when `effort` comes first in the order, below it otherwise. The slider is named by the provider string `chatEffort`. Its header (`__slider-header`, hidden from assistive technology, since the thumb reads the same) shows that name (`__slider-label`) and the current effort's label (`__slider-value`). Its track (`__slider-track`) has a step per effort the model takes, in order, a mark per step (`__slider-mark`, at its place along the line, hidden from assistive technology, with `data-in-range` up to the current step), a fill up to the current step (`__slider-fill`) and the thumb (`__slider-thumb`), whose input reports the current effort's label as `aria-valuetext`. Moving the thumb, by a drag, a press on the track or the arrow, Home and End keys, chooses the effort at its step as [UIC-CHAT-24.2](#uic-chat-242---effort) says, without closing the menu. The thumb is in the popover's tab order: Tab and Shift+Tab move between it and the menu, and Escape closes the popover. A model that takes one effort shows a disabled slider, and a disabled picker's slider chooses nothing.

Implementation: `src/components/chat/chat-effort-slider.tsx`, `src/utils/adapted-slider.tsx`, `src/components/chat/chat-model-picker.tsx`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

### UIC-CHAT-23.8 - Info text

`modelsInfo`, `effortInfo` and `moreModelsInfo` shall lead their part with info text: the common models' and the efforts' section headings and the More models submenu's heading carry it as a [section description](MENU.md#uic-menu-31---sections) (`ui-menu-section__description`), so it is read as the part is entered, and the effort slider shows `effortInfo` below its track (`__slider-info`).

Implementation: `src/components/chat/chat-model-menu.tsx`, `src/components/chat/chat-effort-slider.tsx`
Verification: `src/components/chat/chat-model-picker.test.tsx`

### UIC-CHAT-23.9 - Effort slider fills

The slider's steps shall be the host's `efforts` the current model takes, as many as it lists, with the host's labels, in the host's order; nothing in the slider names, counts or orders them. Any effort's `sliderFill`, at any step, shall give the slider's fill a distinct look while that effort is chosen, as the slider's `data-fill`: `gradient`, a blue-to-purple gradient from the start of the track, or `sparkles`, that gradient with sparkles floating in it (`__slider-sparkle`, eight of them inside the fill, hidden from assistive technology). Without it the fill keeps the accent. `animated` (default `true`) lets the stylesheet animate the sparkles, as the slider's `data-animated`; with `animated={false}`, or while the reader asks for reduced motion, they stay still. Every step keeps its mark, inside the fill as beyond it, except while a `sparkles` fill is chosen: then the slider draws no step marks, only the sparkles.

Implementation: `src/components/chat/chat-effort-slider.tsx`, `src/components/chat/chat-model-picker.tsx`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

### UIC-CHAT-23.10 - Effort slider motion

While `animated`, the reference stylesheet shall glide the slider's thumb and fill to the new step when the effort changes, by a press on a step or the track, a drag or a key, over the standard duration; with `animated={false}`, or while the reader asks for reduced motion, they move at once. The component only reports `data-animated`; the motion is the stylesheet's.

Implementation: `labs/reference/chat.css`
Verification: `e2e/chat-chat-model-picker.spec.ts`

## UIC-CHAT-24 - State

### UIC-CHAT-24.1 - Model

The model shall follow the controlled pair convention ([UIC-COMPOSITION-5](COMPOSITION.md#uic-composition-5---controlled-state)): `model` with `onModelChange`, or uncontrolled from `defaultModel`. The current model is the controlled `model` while `models` lists it; otherwise the first available (not disabled) model among the held choice and `defaultModel`, else the first available model, else the first model. Choosing a model other than the current one calls `onModelChange` with its id.

Implementation: `src/components/chat/use-chat-model-choice.ts`
Verification: `src/components/chat/chat-model-picker.test.tsx`

### UIC-CHAT-24.2 - Effort

The effort shall follow the same convention with `effort`, `defaultEffort` and `onEffortChange`. The current effort is the first of the controlled `effort`, the held choice, `defaultEffort` and the model's `defaultEffort` that the current model takes, else the first effort it takes; a model that takes none has no current effort. Choosing another effort calls `onEffortChange` with its id. When the reader chooses a model that does not take the current effort, the effort moves to that model's `defaultEffort` when it takes it, else to its first effort, and `onEffortChange` reports the move; a model that takes the current effort keeps it without a report, and a model that takes none leaves the held effort as it is for the next model that does. When `model` is controlled, choosing another model requests it through `onModelChange`. A fallback effort is stored if uncontrolled and reported once only after the host commits the requested model. Keeping the original model leaves the effort unchanged. Another selection, a different model or a new storage owner supersedes the request.

Implementation: `src/components/chat/use-chat-model-choice.ts`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

### UIC-CHAT-24.3 - Persisted choice

With `persistKey`, the picker shall keep its uncontrolled model and effort in the provider's storage ([UIC-PROVIDER-6.1](PROVIDER.md#uic-provider-61---storage-adapter)) under that key, as a JSON object with `model` and `effort` ids, written as they change and read when it mounts or the key changes, so a picker mounted again, as after a reload, resumes the choice. A controlled value is never stored. A stored value that cannot be read counts as none, and a stored model or effort that is no longer listed, available or taken falls back as in [UIC-CHAT-24.1](#uic-chat-241---model) and [UIC-CHAT-24.2](#uic-chat-242---effort).

Implementation: `src/components/chat/use-chat-model-choice.ts`
Verification: `src/components/chat/chat-model-picker.test.tsx`, `e2e/chat-chat-model-picker.spec.ts`

## Chat Parts

`ChatParts` renders the content of one message of a [Chat Transcript](CHAT-TRANSCRIPT.md), inside a `ChatMessage`: an ordered list of typed parts (`ChatPart`), each drawn by the component for its type. Text renders as [Markdown](MARKDOWN.md) or plain text, reasoning as [Chat Activity](CHAT.md)'s `ChatReasoning`, tool calls as [Chat Tool Call](CHAT.md) cards, questions as [Chat Question](CHAT.md) cards, and plans, sources, attachments, code and diffs through their own components. Consecutive reasoning and tool calls of one reply fold into a `ChatSteps` group summed up in one line ("Edited files, ran a command"); text written between tool calls splits them into separate groups. `ChatParts` holds no conversation state: the host owns the parts and records the reader's answers, approvals and retries through the callbacks.

The directory also holds the conversation model the chat components share: `ChatPart` and its variants (`chat-part.ts`), `ChatParticipant` and `ChatMessageData` (`chat-conversation.ts`). Each part variant carries the data contract of the component that draws it, plus its `type` and, where the part is not otherwise identified, an optional `id`.

## UIC-CHAT-25 - Parts

### UIC-CHAT-25.1 - Parts in order

`ChatParts` shall render a `ui-chat-parts` root holding its `parts` in order, each drawn by the component for its `type` ([UIC-CHAT-26](#uic-chat-26---text) to [UIC-CHAT-28](#uic-chat-28---other-parts)). Each part is keyed by its type and `id`, or its type and position when it has no `id`, so a part keeps its element and state while the message streams and parts are added after it.

Implementation: `src/components/chat/chat-parts.tsx`, `src/components/chat/chat-parts-grouping.ts`, `src/components/chat/chat-part-view.tsx`
Verification: `src/components/chat/chat-parts.test.tsx`, `src/components/chat/chat-parts-grouping.test.ts`

### UIC-CHAT-25.2 - DOM ids

`ChatParts` shall namespace each tool call's and question's derived DOM id by its own stable instance identity. With a `messageId`, the suffix shall include it (`<instance>-<messageId>-<part id>`), the message id percent-encoded with its hyphens too (`m-1` writes `m%2D1`), so the first hyphen ends it and no two messages' parts share a DOM id, whatever their ids hold (`m-1` with `p` and `m` with `1-p` stay apart); the callbacks receive both original ids as `{ messageId, partId }`. Without a `messageId` the suffix is the part's `id` and callbacks use the generated instance id as `messageId`. Pass the logical message id when routing responses to a controller. Repeated opaque message and part ids in separate instances shall remain independent; callback ids stay unchanged. Opaque message IDs with isolated UTF-16 surrogates shall keep distinct DOM IDs. Retained draft and request keys shall use logical message/part identities, never the generated DOM namespace, so virtual remounts restore their state.

Implementation: `src/components/chat/chat-parts.tsx`, `src/components/chat/chat-part-view.tsx`, `src/components/chat/chat-part-state.ts`
Verification: `src/components/chat/chat-part-view.test.tsx`, `src/components/chat/chat-instance-identity.test.tsx`

### UIC-CHAT-25.3 - Hooks and caller attributes

`ChatParts` shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes and `id` to its root. The components it draws keep their own hooks.

Implementation: `src/components/chat/chat-parts.tsx`, `src/components/chat/chat-parts-hooks.ts`
Verification: `src/components/chat/chat-parts.test.tsx`

## UIC-CHAT-26 - Text

### UIC-CHAT-26.1 - Markdown

A text part shall render through [Markdown](MARKDOWN.md) as `ui-chat-parts__text` with `data-format="markdown"`, unless its `format` is `plain` or, without a `format`, the `textFormat` prop is `plain` (`textFormat` defaults to `markdown`). While the part's `status` is `streaming`, the Markdown renders in its streaming mode ([UIC-MARKDOWN-2.11](MARKDOWN.md#uic-markdown-211---streaming-incomplete-syntax)), so incomplete syntax at the end renders as it will once complete.

Implementation: `src/components/chat/chat-text-part.tsx`
Verification: `src/components/chat/chat-text-part.test.tsx`, `e2e/chat-chat-parts.spec.ts`

### UIC-CHAT-26.2 - Code blocks and citations

The Markdown of every text part shall draw fenced and indented code as `CodeBlock` ([UIC-CODE-BLOCK-4.1](CODE-BLOCK.md#uic-code-block-41---code-block-override)), highlighted by its fence language ([UIC-CODE-BLOCK-1.4](CODE-BLOCK.md#uic-code-block-14---highlighting)), a plain-text fence wrapping its lines and code scrolling sideways within the message, and `[n]` markers as `ChatCitation`s of the sources of the message's `sources` parts, taken in order across those parts ([UIC-CHAT-38.1](CHAT.md#uic-chat-381---citation-override)); a marker inside a link or a task label stays text, so no link or button nests in another. With `onApplyCode`, each fenced block shows Apply, which calls `onApplyCode` with the block's value and a code part made from the fence (`{ type: 'code', code, language }`). These overrides stay the same objects while the sources' content (each source compared field by field, with no serialisation) and the presence of `onApplyCode` stay the same, so a streaming message keeps its finished blocks ([UIC-MARKDOWN-2.12](MARKDOWN.md#uic-markdown-212---finished-blocks)), and Apply calls the latest `onApplyCode`.

Implementation: `src/components/chat/chat-text-part.tsx`
Verification: `src/components/chat/chat-text-part.test.tsx`, `e2e/chat-chat-parts.spec.ts`

### UIC-CHAT-26.3 - Plain text

A plain text part shall render its `text` as written in a `<div>` (`ui-chat-parts__text`, `data-format="plain"`), with a `<br>` at each line break, through [Text Match](TEXT-MATCH.md).

Implementation: `src/components/chat/chat-text-part.tsx`
Verification: `src/components/chat/chat-text-part.test.tsx`, `e2e/chat-chat-parts.spec.ts`

### UIC-CHAT-26.4 - Mention and command tokens

Each of a text part's `tokens` shall show its `label` as a pill (`ui-chat-parts__token`, `data-kind` `mention`, `command` or `trigger`, the last for an entry of a host's own trigger vocabulary) in place of the range of `text` it covers, in both formats. In Markdown the pill takes the place of the token's text wherever Markdown reads it as text, inside emphasis, links and lists as elsewhere, and text beside it keeps its citations; where Markdown shows the source as written (code, a link's target, an image), the token's text stays as written. Tokens outside the text or overlapping an earlier token are ignored. Only the listed tokens become pills: any other text, including characters that look like the markers that carry tokens through Markdown (written as is or as entities), stays text, in text, code and links alike, and never adds or hides a token. Each token's marker stays a few characters long however many such characters or tokens the text holds, so the Markdown source grows in proportion to the text. Tokens are compared field by field, so a host that rebuilds the array on each render keeps the Markdown overrides. While a part with tokens streams, the overrides stay the same objects as long as its listed tokens do, so its finished blocks are not rendered again (UIC-MARKDOWN-2.12), and a text that continues the previous one parses only its unsettled end to place its tokens, so each chunk's work does not grow with the reply. Text without a numeric entity (`&#`) shall be parsed once per chunk to place its tokens, since no other text can decode to a marker. For appends, marker detection shall reuse the marker keys and literal token positions of settled blocks. It scans the new source, any unfinished marker and changed Markdown nodes. Replacing the text or introducing a marker collision, even through decoded entities, triggers a full check.

Implementation: `src/components/chat/chat-text-part.tsx`, `src/components/chat/chat-text-tokens.ts`
Verification: `src/components/chat/chat-text-part.test.tsx`, `src/components/chat/chat-text-tokens.test.ts`, `src/components/chat/chat-text-token-streaming.test.ts`, `src/components/chat/chat-text-token-literals.test.tsx`, `e2e/chat-chat-parts.spec.ts`

### UIC-CHAT-26.5 - Record references

A token of kind `reference` (an opaque record `id`, its `label` and an optional host `recordType`) shall show in its pill (`data-kind` `reference`), in both formats and wherever UIC-CHAT-26.4 places pills, a neutral `MessageReference` whose default label is the token label, with what `getReference({ id, label, recordType })` returns for it (its label override, name, icon, link, icon links, supporting content or preview); without `getReference`, or when it returns nothing, the chip shows only the label. The parts never fetch the record, and a link reaches it through the provider's link renderer. Inside a Markdown link or a task item's label the chip drops its links and preview (the host's `href`, `isExternal`, `links` and `preview`), so no link nests in another control and server markup hydrates cleanly. The label and the host's values render as text, never as markup.

Implementation: `src/components/chat/chat-text-part.tsx`, `src/components/chat/chat-parts.tsx`
Verification: `src/components/chat/chat-text-part.test.tsx`, `src/components/chat/chat-reference-places.test.tsx`, `e2e/chat-chat-parts.spec.ts`

### UIC-CHAT-26.6 - Math

A Markdown text part shall read `$…$` as inline math and `$$…$$` as display math unless `math` is `false` (`ChatParts` and `Chat` take `math`, default `true`, and `renderMath`), with the comments' dollar rules ([UIC-COMMENT-THREAD-3.7](COMMENT-THREAD.md#uic-comment-thread-37---math)): dollar amounts such as `$5 and $10` stay text, a backslash escapes a `$`, and math holds no backtick and no blank line. Math is found between the part's tokens before Markdown and carried through it like a token (UIC-CHAT-26.4), so its source is never read as emphasis, links or citations, and a code span or code block shows the dollars inside it as written. While a part streams, math already found keeps its element, so finished math is not typeset again.

Each math span is a `ui-chat-parts__math` slot that publishes `data-display` (`inline` or `display`) and, while a renderer typesets it, `data-status` (as the [Math Preview](MATH-PREVIEW.md) does). Its source is typeset by `renderMath`, else by the provider's `renderMath` ([UIC-PROVIDER-9.1](PROVIDER.md#uic-provider-91---math-renderer)), and drawn through the Math Preview's MathML allow-list inside a `ui-math-preview` element; math wider than the message scrolls inside it. Until it typesets, when it does not, and when neither supplies a renderer, the slot shows the source as written, with the dollars, in a `ui-chat-parts__math-source` slot; for refused math the slot's `title` holds the renderer's message. With `math` `false`, and always in `plain` text, the dollars stay text. The composer is unchanged: it sends the dollars as text. Math typeset once stays: a `renderMath` that is a new function each render keeps the math shown and is not asked again for it, while another `renderMath` of the provider typesets the math shown again and replaces it once it answers, and math that mounts again (a message coming back into a virtual window) draws at once from the last 200 sources its renderer typeset. Source longer than 10,000 characters, the [Math Preview](MATH-PREVIEW.md)'s limit, is never typeset: it shows as written, and its `title` is the provider string `mathTooLong`. Inline math also ends with its block, and a price or currency sign opens none, by the comments' rules.

Implementation: `src/utils/math-text.tsx`, `src/components/chat/chat-text-math.ts`, `src/components/chat/chat-text-part.tsx`, `src/components/chat/chat-parts.tsx`
Verification: `src/components/chat/chat-text-math.test.tsx`

### UIC-CHAT-26.7 - Images

`ChatParts` shall draw the images in a message's Markdown (its text, reasoning and questions) by `images`, the [Markdown image policy](MARKDOWN.md#uic-markdown-214---image-policy). `link`, the default, loads nothing: each image is a link to its source, named by its text. A reply repeats what the model read, and the address of an image that loads on its own can carry the conversation to any server. A host that trusts or proxies its images sets `show`. `Chat` passes its `messageImages`, with the same default, to every message. Attachments of a files part are the host's own and load as before.

Implementation: `src/components/chat/chat-parts.tsx`, `src/components/chat/chat-text-part.tsx`, `src/components/chat/chat-part-view.tsx`, `src/components/chat/use-message-context.ts`
Verification: `src/components/chat/chat-images.test.tsx`, `e2e/chat-chat-parts.spec.ts`

### UIC-CHAT-26.8 - Links and line breaks

With `webLinks`, `ChatParts` shall make each web address written as plain text a link of the same words: in Markdown text, reasoning and questions as [UIC-MARKDOWN-1.15](MARKDOWN.md#uic-markdown-115---written-web-addresses) says, and in plain text, line by line. `linkSchemes` keeps links of the host's own schemes in Markdown text, reasoning and questions ([UIC-MARKDOWN-1.16](MARKDOWN.md#uic-markdown-116---links-of-the-hosts-schemes)); such a link reaches the host through the provider's link renderer. `lineBreaks` draws every line break of a Markdown text part as one ([UIC-MARKDOWN-1.17](MARKDOWN.md#uic-markdown-117---typed-line-breaks)); plain text keeps its lines always. A reference token whose `id` and `label` are one web address is a chip that opens it, unless `getReference` answers for it ([UIC-MESSAGE-COMPOSER-4.17](MESSAGE-COMPOSER.md#uic-message-composer-417---web-addresses)). `ChatReasoning` and `ChatQuestion` take `webLinks` and `linkSchemes` of their own. All are off by default.

Implementation: `src/components/chat/chat-parts.tsx`, `src/components/chat/chat-part-view.tsx`, `src/components/chat/chat-text-part.tsx`, `src/components/chat/chat-reasoning.tsx`, `src/components/chat/chat-question.tsx`, `src/components/chat/chat-question-text.tsx`
Verification: `src/components/chat/chat-links.test.tsx`

## UIC-CHAT-27 - Agent parts

### UIC-CHAT-27.1 - Reasoning

A reasoning part shall render as `ChatReasoning` with its `text`, `title`, `status` and `durationMs`, opening on its own while it streams unless `expandsActivity` is false, its Markdown streaming while the reasoning does ([UIC-CHAT-7.4](CHAT.md#uic-chat-74---format)).

Implementation: `src/components/chat/chat-part-view.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`

### UIC-CHAT-27.2 - Tool calls

A tool-call part may set `grouping: 'standalone'` to render as its own native row, keeping its label, kind/status glyph, literal result and duration visible without a custom renderer. The default `auto` policy still groups consecutive activity. `defaultExpanded` initializes details; `expandedParts` and `onExpandedPartsChange` control them by part ID. Each row remains independent and its default yields to retained reader choices.

A tool-call part shall render as a `ChatToolCall` with its data and the `row` variant ([UIC-CHAT-39.8](CHAT.md#uic-chat-398---variant)), in a group of steps unless marked `standalone` ([UIC-CHAT-29.1](#uic-chat-291---grouping)), so every call of a reply takes the same styles and keeps its state as the reply streams. Approve, Deny and Always allow show while its approval waits only when `onApprove`, `onDeny` and `onAlwaysAllow` are given, and call them with `{ messageId, partId }` (and the reader's reason, for `onDeny`).

Implementation: `src/components/chat/chat-part-view.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`, `src/components/chat/chat-standalone.test.tsx`

### UIC-CHAT-27.3 - Tool renderers

`toolRenderers` shall map a tool's `name` to a `ChatToolRenderer` whose `render(call, handlers)` draws that tool's calls: in place of the card's body by default (the card keeps its title, status, error and approval), or in place of the whole card with `replaces: 'card'`. `handlers` holds the call's `onApprove`, `onDeny(reason?)` and `onAlwaysAllow`, bound to the call, each present only when `ChatParts` has the callback. Tool names, part ids and message ids are looked up as own keys, so a tool named after an `Object` member, such as `constructor`, `__proto__` or `toString`, uses only a renderer registered under that name and otherwise draws the standard card.

Implementation: `src/components/chat/chat-part-view.tsx`, `src/components/chat/chat-parts.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`, `src/components/chat/chat-part-own-keys.test.tsx`, `e2e/chat-chat-parts.spec.ts`

### UIC-CHAT-27.4 - Questions

A question part shall render as a `ChatQuestion` card with its data. Submitting calls `onAnswerQuestion` with `{ messageId, partId }` and the answers, and the card awaits a promise it returns ([UIC-CHAT-32.7](CHAT.md)); without `onAnswerQuestion` the card is read-only ([UIC-CHAT-32.9](CHAT.md)). Dismiss shows only with `onDismissQuestion`, which receives `{ messageId, partId }` and is awaited likewise. `questionAnsweredMark` becomes each card's `answeredMark` ([UIC-CHAT-33.4](CHAT.md)).

Implementation: `src/components/chat/chat-part-view.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`

### UIC-CHAT-27.5 - Tool glyphs

`toolGlyphs` shall map a tool's `name` to a `GlyphComponent` that becomes the `glyph` of that tool's calls, shown once a call succeeded in place of its kind's glyph or letter glyph ([UIC-CHAT-39.9](CHAT.md#uic-chat-399---tool-glyph-and-letter)), whether the call stands alone or in a group of steps. A call part's `source` passes on to its card. `animatedToolGlyphs` (default `true`) passes on to every call as its `animatesGlyph` ([UIC-CHAT-39.10](#uic-chat-3910---animated-glyphs)). Tool names are looked up as own keys, as for `toolRenderers`. A group of steps still sums its calls up by kind.

Implementation: `src/components/chat/chat-part-view.tsx`, `src/components/chat/chat-parts.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`

## UIC-CHAT-28 - Other parts

### UIC-CHAT-28.1 - Plan

A plan part shall render as `ChatPlan` with its `title` and `steps`.

Implementation: `src/components/chat/chat-part-view.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`

### UIC-CHAT-28.2 - Sources

A sources part shall render as `ChatSources` with its `sources`, collapsed until the reader opens it ([UIC-CHAT-36.4](CHAT.md#uic-chat-364---collapsed-by-default)). A sources part with an `id` keeps the reader's choice by that `id` ([UIC-CHAT-30.1](#uic-chat-301---readers-choices)). Each sources part keeps its own disclosure. Numbering continues across these parts, so each list starts at one plus the number of sources in earlier parts of the message.

Implementation: `src/components/chat/chat-part-view.tsx`, `src/components/chat/chat-parts-grouping.ts`, `src/components/chat/chat-sources.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`, `src/components/chat/chat-text-part.test.tsx`, `e2e/chat-chat-parts.spec.ts`

### UIC-CHAT-28.3 - Files

A files part shall render as `AttachmentList` with its `attachments`; with `onRetryAttachment`, a failed upload shows Retry, which calls it with the attachment's `id`.

Implementation: `src/components/chat/chat-part-view.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`

### UIC-CHAT-28.4 - Code and terminal

A code part shall render as `CodeBlock` with its `code`, `language`, `title` and `variant` (`terminal` for terminal output), highlighted by its `language` ([UIC-CODE-BLOCK-1.4](CODE-BLOCK.md#uic-code-block-14---highlighting)). With `onApplyCode`, the block shows Apply, which calls `onApplyCode` with the block's value and the part.

Implementation: `src/components/chat/chat-part-view.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`

### UIC-CHAT-28.5 - Diff

A diff part shall render a `ui-chat-parts__diff` element holding its `title`, when it has one, in `ui-chat-parts__diff-title`, then a `TextDiff` of its `oldText` and `newText` named by that title.

Implementation: `src/components/chat/chat-part-view.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`

### UIC-CHAT-28.6 - Custom parts

A custom part shall render what `renderPart(part)` returns, and nothing without `renderPart`.

Implementation: `src/components/chat/chat-part-view.tsx`
Verification: `src/components/chat/chat-part-view.test.tsx`

## UIC-CHAT-29 - Steps

### UIC-CHAT-29.1 - Grouping

A run of consecutive reasoning and tool-call parts shall fold into one `ChatSteps` group, holding them in order, when it holds a tool call, even a single tool call that ends the message. A call therefore keeps its place in the tree as further parts stream after it: its denial reason, focus, custom body state and the reader's open and closed choices survive the update. A run without a tool call stays as reasoning parts on their own. A tool call marked `standalone` ends the run and appears on its own. Other part types, such as text the assistant writes between tool calls, also end the run.

Implementation: `src/components/chat/chat-parts-grouping.ts`, `src/components/chat/chat-parts.tsx`
Verification: `src/components/chat/chat-parts-grouping.test.ts`, `src/components/chat/chat-parts.test.tsx`

### UIC-CHAT-29.2 - Running and summary

A group shall run (`ChatSteps`' `isRunning`: open, "Working…") while `isStreaming` is true and either it ends the message or one of its steps is still at work (reasoning streaming, a tool call `pending` or `running`), and while one of its tool calls is `running` in a message that no longer streams (a reply the reader steered, [UIC-CHAT-12.9](#uic-chat-129---steering-without-stopping)); otherwise it has ended and collapses, unless the reader chose otherwise or a call in it waits for approval ([UIC-CHAT-29.3](#uic-chat-293---approvals-in-a-group)); a failed call does not hold it open ([UIC-CHAT-29.4](#uic-chat-294---failures-in-a-group)). So a group of successful steps collapses once the answer after it starts streaming. With `expandsActivity` false a running group stays closed until the reader opens it. While its latest step is reasoning that streams, the group is labelled by that reasoning's `title`, when it has one. While one of its tool calls is `running`, the group's busy indicator shall be the animated glyph of the latest running call's `kind` (`ChatSteps`' `runningKind`), as on the call itself ([UIC-CHAT-39.10](#uic-chat-3910---animated-glyphs)), carrying the `ui-chat-steps__spinner` class, and the spinner otherwise: with `animatedToolGlyphs` false (`ChatSteps`' `animatesGlyph`), when the provider replaced that kind's glyph, or when the reader asks for reduced motion. Once it has ended it is summed up by its `actions`: how many of its tool calls of each `kind` (`other` when the call has none) succeeded, kinds in the order they first appear, then how many calls did not (`failed`, `denied`, `cancelled`, or still waiting; `undoneCount`), so an edit the reader refused never reads as "Edited a file"; its reasoning does not show in the summary.

Implementation: `src/components/chat/chat-parts.tsx`, `src/components/chat/chat-parts-grouping.ts`, `src/components/chat/chat-steps.tsx`, `src/components/chat/tool-call-running-glyph.tsx`
Verification: `src/components/chat/chat-parts-grouping.test.ts`, `src/components/chat/chat-parts.test.tsx`, `e2e/chat-chat-parts.spec.ts`, `src/components/chat/tool-call-animated-glyphs.test.tsx`

### UIC-CHAT-29.3 - Approvals in a group

A group holding a tool call whose approval waits (`approval-requested` without a decision) shall be open by default, even once the message no longer streams. When a call in a group the reader closed starts waiting for approval, or already waits as `ChatParts` mounts, `onExpandedPartsChange` receives the group as open. The group opens as if the reader had opened it, subject to the owner's acceptance when controlled. The reader can close it again. Group and call ids are compared separately, so punctuation in either id cannot hide a new request.

Implementation: `src/components/chat/chat-parts.tsx`, `src/components/chat/use-parts-expansion.ts`
Verification: `src/components/chat/chat-parts.test.tsx`

### UIC-CHAT-29.4 - Failures in a group

A failed tool call (`failed`) in a group shall show as a row like its other steps, its card closed ([UIC-CHAT-41.1](CHAT.md#uic-chat-411---expanded-state)) so its error waits in the body ([UIC-CHAT-40.5](CHAT.md#uic-chat-405---error)). A failure calls nothing open: the group runs and collapses as [UIC-CHAT-29.2](#uic-chat-292---running-and-summary) says, whether the call fails while the group runs, in the update that ends the run, or was already failed when `ChatParts` mounts, as in loaded history; a group or card the reader closed stays closed, and `onExpandedPartsChange` is not called for it. The reader opens the group and the card to read the error, and those choices hold over later renders and remounts as [UIC-CHAT-30.1](#uic-chat-301---readers-choices) says.

Implementation: `src/components/chat/chat-parts.tsx`, `src/components/chat/chat-tool-call.tsx`
Verification: `src/components/chat/chat-parts.test.tsx`, `src/components/chat/chat.test.tsx`, `e2e/chat-chat-parts.spec.ts`

### UIC-CHAT-29.5 - Host labels

`toolGroupLabels` shall be called for every group of steps with a `ChatToolGroup`: its `kinds` (the kinds of its tool calls, each once, in the order they first appear, `other` for a call without one), its `statuses` (each tool call's status, in order) and `isRunning` (whether it runs, UIC-CHAT-29.2). What it returns (`ChatToolGroupLabels`) labels the group: `running` while it runs, in place of "Working…" and its reasoning's title, `complete` once it ended, in place of the summary ([UIC-CHAT-8.6](#uic-chat-86---labels-and-lead-glyph)), and `glyphKind`, the kind whose glyph leads it, animated while it runs and still once it ended. `glyphKind` defaults to the group's kind when all its calls are of one kind, so a group that only searches shows "Inspecting…" led by the animated search glyph, then "Inspected" led by the still magnifying glass; a group of several kinds without `glyphKind` keeps its default glyphs. A group stays one expandable parent between the text around it. Returning `undefined`, or leaving a label out, keeps the default for it, so groups the host does not recognize, such as mixed groups, keep "Working…" and their summary.

Implementation: `src/components/chat/chat-parts.tsx`, `src/components/chat/chat-parts-grouping.ts`, `src/components/chat/chat-steps.tsx`
Verification: `src/components/chat/chat-parts.test.tsx`, `src/components/chat/chat-preset.test.tsx`

## UIC-CHAT-30 - Expansion

### UIC-CHAT-30.1 - Reader's choices

The reader's choices shall use `ChatPartsExpansion`, with two required records. `parts` holds choices for reasoning, tool calls and sources by their literal part ids. `groups` holds choices for groups of steps by the literal id of the first step. Sources without an id keep only local state. Without `expandedParts`, `ChatParts` keeps the choices itself, so they survive a part moving into a group and the message completing. With `expandedParts`, the owner controls each keyed disclosure. Missing entries follow the disclosure's default, including its progress and the tool's `defaultExpanded`. `onExpandedPartsChange` proposes both records on each toggle. The visible state changes only when the owner accepts the proposal or a default changes. Supplying two empty records restores the defaults. Activity that follows its progress stays open while its panel holds focus.

Implementation: `src/components/chat/use-parts-expansion.ts`, `src/components/chat/chat-part-view.tsx`, `src/components/chat/chat-parts.tsx`, `src/components/chat/chat-parts-grouping.ts`, `src/components/chat/activity-disclosure.tsx`, `src/components/chat/chat-steps.tsx`, `src/components/chat/chat-reasoning.tsx`
Verification: `src/components/chat/chat-parts.test.tsx`, `src/components/chat/chat-part-view.test.tsx`, `src/components/chat/chat-standalone.test.tsx`, `e2e/chat-chat-parts.spec.ts`

## Chat Question

`ChatQuestion` is an inline card in which an agent asks the reader one or several questions inside a conversation. Each question is answered by one option (radios), any options (checkboxes) or the reader's own words; options may carry a description, a "Recommended" badge and a Markdown preview, and a question may offer "Other" with a field for the reader's own words. A pending card shows its questions as tabs with a counter, one question at a time; the reader picks any question by its tab or steps with Back and Next. Submit sends every answer at once, and the host may accept them asynchronously: the card is locked while they are sent and keeps every answer when they are refused. Without an answer handler a pending card is read-only. Once answered the card collapses to a summary of the answers; once dismissed it says so. The card takes the `ChatQuestionData` fields of a message part, so a conversation renders it by spreading the part's data.

## UIC-CHAT-31 - Card and questions

### UIC-CHAT-31.1 - Card

`ChatQuestion` shall render a `ui-chat-question` root with `role="group"`, named by its first question through the provider's `questionAsked` string (`Question: <first question>`, or `3 questions: <first question>` for several), so the name differs from the question group inside it; its `id` is the card's `id`. It takes the data fields `id`, `questions`, `status` and `answers` (`ChatQuestionData`), `onSubmit`, `onDismiss` `images` ([UIC-CHAT-31.9](#uic-chat-319---rich-text)) and `answeredMark` ([UIC-CHAT-33.4](#uic-chat-334---answered-tabs)), publishes `status` as `data-status` (`pending`, `answered` or `dismissed`), `data-stepped` while it holds more than one question, `data-submitting` while a request it sent is unsettled (UIC-CHAT-32.7) and `answeredMark` as `data-answered-mark`.

Implementation: `src/components/chat/chat-question.tsx`, `src/components/chat/chat-question-model.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-question.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-31.2 - Question

A pending card shall render through the [Questionnaire](QUESTIONNAIRE.md) parts: a stepping `Questionnaire` (`ui-chat-question__form`) over the questions' ids, whose current question follows the card's step, which reads the answered questions from the card's drafts (UIC-QUESTIONNAIRE-1.4) and is read-only while the card is (UIC-QUESTIONNAIRE-1.5). Each question is a `QuestionnaireItem` (`ui-chat-question__item`, a `<fieldset>` named by the question, required while the reader can answer) that publishes the question's `selectionMode` as `data-selection-mode` (`single`, `multiple` or `none`) and holds the question's title in its `QuestionnaireTitle` (`ui-chat-question__question`, a `<legend>`), the rest of its text ([UIC-CHAT-31.9](#uic-chat-319---rich-text)) and then its answer; every question is mounted in the shown panel and only the shown one is visible. The question's `header` labels its tab ([UIC-CHAT-33.1](#uic-chat-331---tabs)).

Implementation: `src/components/chat/chat-question-item.tsx`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-question.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-31.3 - Single choice

A `single` question shall draw its options as `QuestionnaireChoices` (`ui-chat-question__options`, role `radiogroup`, named by the question's text), one `QuestionnaireChoice` radio per option, in order, each a `ui-chat-question__option` that publishes `data-selected` while chosen. The chosen option ends its label with a decorative check glyph (`ui-chat-question__check`, hidden from assistive technology), so a stylesheet may draw the options as rows without radios. The group follows the radio group pattern of the WAI-ARIA Authoring Practices: Tab enters it once, on the chosen radio or else the first; the arrow keys move to the next or previous radio, wrapping at the ends, and choose it; Space chooses the focused radio.

Implementation: `src/components/chat/chat-question-choices.tsx`, `src/components/chat/chat-question-fields.tsx`
Verification: `src/components/chat/chat-question.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-31.4 - Multiple choice

A `multiple` question shall draw its options as `QuestionnaireChoices` (`ui-chat-question__options`, role `group`, named by the question's text), one `QuestionnaireChoice` checkbox per option, in order, each a `ui-chat-question__option` that publishes `data-selected` while ticked. Each box is a Tab stop and Space toggles it.

Implementation: `src/components/chat/chat-question-choices.tsx`, `src/components/chat/chat-question-fields.tsx`
Verification: `src/components/chat/chat-question.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-31.5 - Free text

A `none` question shall be answered in the reader's own words only: a required single-line [Text Field](TEXT-FIELD.md) (`ui-chat-question__text`) named by the question's text, with the provider's `questionAnswerPlaceholder` as its hint. Its options are ignored.

Implementation: `src/components/chat/chat-question-item.tsx`, `src/components/chat/chat-question-fields.tsx`
Verification: `src/components/chat/chat-question.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-31.6 - Options

An option's `label` shall name its radio or checkbox, and its `description` render after it in `ui-chat-question__description`, which describes the input (`aria-describedby`). An option with `isRecommended` adds a small info [Badge](BADGE.md) (`ui-chat-question__recommended`) with the provider's `questionRecommended` string after the label, inside the input's name, and its wrapper publishes `data-recommended`. A recommended option is not chosen for the reader.

Implementation: `src/components/chat/chat-question-fields.tsx`, `src/core/strings/chat-question.ts`
Verification: `src/components/chat/chat-question.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-31.7 - Other

A question with `allowsOther` shall end its options with one named by the provider's `questionOther` string, whose wrapper publishes `data-other`. While Other is chosen, a required multiline [Text Field](TEXT-FIELD.md) (`ui-chat-question__other`, named by `questionOtherAnswer`, with the `questionAnswerPlaceholder` hint) follows the group for the reader's own words: a text area that does not grow by itself, so the reference stylesheet's resize handle lets the reader drag it taller. Choosing Other by a press or Space moves focus to the field; an arrow key that moves onto Other while walking the radios chooses it but keeps focus on the radio, so the arrow keys keep moving and Tab reaches the field next. In a `single` question Other replaces the chosen option; in a `multiple` one it adds to the ticked options. The words are kept while another option is chosen.

Implementation: `src/components/chat/chat-question-choices.tsx`, `src/components/chat/chat-question-model.ts`
Verification: `src/components/chat/chat-question.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-31.8 - Previews

The group, the Other field and the preview of a question with options shall sit in `ui-chat-question__answer`, which publishes `data-has-preview` while an option has a `preview`. The preview (`ui-chat-question__preview`, a `group` named by the provider's `questionPreview` string from the option's label) shows the option's `preview` through [Markdown](MARKDOWN.md), after the group, for the option whose radio or checkbox has focus; while none has focus it shows the first chosen option with a nonblank preview, skipping whitespace-only previews, and nothing while that is none or the focused option has no preview. The reference stylesheet sets it beside the options, or below them on a narrow card, and wraps its code rather than scrolling it, since a scrolling preview is one more Tab stop (the browser makes a scroll container without focusable content focusable).

Implementation: `src/components/chat/chat-question-choices.tsx`, `src/components/chat/chat-question-model.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-question.test.tsx`, `src/components/chat/chat-question-model.test.ts`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-31.9 - Rich text

A question's `question` and an option's `description` shall be [Markdown](MARKDOWN.md): bold, italic, strikethrough, inline code, links, lists, quotes and code blocks render as `Markdown` renders them, and raw HTML stays text. The question's opening paragraph or heading is its title: its inline elements fill the `QuestionnaireTitle`, and its words, without their formatting, name the card (UIC-CHAT-31.1), its choices (UIC-CHAT-31.3, UIC-CHAT-31.4) and its free-text field (UIC-CHAT-31.5). The blocks after the title render as `Markdown` in a `QuestionnaireDescription` (`ui-chat-question__body`), which describes the question's fieldset. A question that opens with another block, such as a list, is all title. A description of one paragraph renders as inline elements; one of several blocks renders as `Markdown`. An answered card's summary and a dismissed card show each question's title. Option labels stay plain text. Images in the question, the descriptions and the previews show by `images`, `link` by default ([UIC-CHAT-26.7](#uic-chat-267---images)).

Implementation: `src/components/markdown/markdown-words.ts`, `src/components/chat/chat-question-text.tsx`, `src/components/chat/chat-question-item.tsx`, `src/components/chat/chat-question-fields.tsx`, `src/components/chat/chat-question-summary.tsx`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-question-text.test.tsx`, `src/components/chat/chat-images.test.tsx`, `e2e/chat-chat-question.spec.ts`

## UIC-CHAT-32 - Answering

### UIC-CHAT-32.1 - Answers

A question shall count as answered once it has an option chosen or Other chosen, and words whenever Other is chosen; a `none` question once it has words (text that is not only white space). The answer of a question is a `ChatQuestionAnswer`: its `questionId`, the chosen options' ids in `optionIds` in the order they are offered, and, when Other is chosen or the question is `none`, the trimmed words in `otherText`. Question ids are the caller's own keys: any string, including one that names an `Object` member such as `constructor`, `__proto__` or `toString`, keeps its own draft and answer. A draft is read against the question as it stands: a chosen option the question no longer offers is dropped, a `single` question keeps at most one option and no option beside Other, Other counts only while `allowsOther` is set, and a `none` question keeps no options. Whether the question is answered, and its answer, follow that reading, so a draft left with no choice is unanswered again.

Implementation: `src/components/chat/chat-question-model.ts`, `src/components/chat/chat-question-pending.tsx`
Verification: `src/components/chat/chat-question-model.test.ts`, `src/components/chat/chat-question.test.tsx`, `src/components/chat/chat-part-own-keys.test.tsx`, `src/components/chat/chat-question-revalidate.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-32.2 - Submit

A pending card with `onSubmit` and at least one question shall draw a primary Submit [Button](BUTTON.md) (`ui-chat-question__submit`, the provider's `questionSubmit` string) in `ui-chat-question__actions`, after the last question in a stepped card. Until every question is answered it is unavailable but focusable (`aria-disabled="true"`) and hints why in a tooltip (`questionAnswerAllToSubmit`). Pressing it calls `onSubmit` with one answer per question, in order. The card stays pending until its `status` changes. With no questions the card hides Submit and sends no answers, even on a form submission. Dismiss remains available when supplied.

Implementation: `src/components/chat/chat-question-pending.tsx`, `src/core/strings/chat-question.ts`
Verification: `src/components/chat/chat-question-pending.test.tsx`, `e2e/chat-chat-question.spec.ts`, `src/components/chat/chat-question-tabs.test.tsx`

### UIC-CHAT-32.3 - Dismiss

With `onDismiss`, a pending card shall end its actions with a ghost Dismiss [Button](BUTTON.md) (`ui-chat-question__dismiss`, the provider's `dismiss` string) that calls it, whether or not the card can be answered. A promise it returns is awaited as the answers are (UIC-CHAT-32.7, UIC-CHAT-32.8). Without `onDismiss` there is no Dismiss button.

Implementation: `src/components/chat/chat-question-pending.tsx`, `src/components/chat/chat-card-request.ts`
Verification: `src/components/chat/chat-question-pending.test.tsx`, `src/components/chat/chat-question-request.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-32.4 - Enter in an answer field

Enter without a modifier, outside an input method's composition, in the free-text field or the Other field of a card that can be answered and sends nothing (UIC-CHAT-32.7, UIC-CHAT-32.9) shall go on as the primary button would: to the next question, or from the last question submit, or, when an earlier question is still open, to it. While the shown question has no answer, Enter instead shows the field's validation. In the Other field's text area, Enter with a modifier keeps its native meaning, so Shift+Enter starts a new line.

Implementation: `src/components/chat/chat-question-fields.tsx`, `src/components/chat/chat-question-pending.tsx`
Verification: `src/components/chat/chat-question-pending.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-32.5 - Validation

The free-text and Other fields shall be required fields (UIC-FIELD-3.1), except while read-only (UIC-CHAT-32.7, UIC-CHAT-32.9), that show their validation once focus leaves them or Enter asks for an answer they lack: the message renders in the field's message slot, is announced, and the input reports `aria-invalid` and `aria-errormessage`. Their committed value follows their value, so they are never dirty: they draw no restore button and leave Escape to the conversation around them.

Implementation: `src/components/chat/chat-question-fields.tsx`
Verification: `src/components/chat/chat-question-pending.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-32.6 - Focus once settled

When the reader's Submit or Dismiss is followed by the card leaving `pending`, focus shall move to the card's root (focusable by script while not pending) if it was lost with the pressed button or is still inside the card, so keyboard focus never falls to the page; focus the reader moved elsewhere stays there.

Implementation: `src/components/chat/chat-question.tsx`
Verification: `src/components/chat/chat-question-pending.test.tsx`

### UIC-CHAT-32.7 - Submitting

`onSubmit` and `onDismiss` may return a promise. From the press (or Enter) until it settles, the card shall be submitting: the root publishes `data-submitting`, the button pressed is pending ([Button](BUTTON.md)'s `isPending`: it keeps focus and refuses presses), the other actions are unavailable, and the answers are read-only (a read-only radio or checkbox group publishes `data-readonly` and `aria-readonly`; a field that has focus keeps it). One request runs at a time: a second press or Enter sends nothing, including before the submitting state renders. When the promise resolves the card is no longer submitting and keeps the answers as given, staying pending until the host changes its `status`. A callback that returns no promise leaves no submitting state. The requests belong to the card's pending lifetime, which ends when the card leaves pending or changes `id`: a card pending again, even with the same `id`, starts unlocked and sends at once, and a request from an earlier lifetime that settles later changes nothing.

Implementation: `src/components/chat/chat-card-request.ts`, `src/components/chat/chat-question.tsx`, `src/components/chat/chat-question-pending.tsx`, `src/components/chat/chat-question-choices.tsx`, `src/components/chat/chat-question-fields.tsx`, `labs/reference/chat.css`, `src/components/chat/use-retained-state.ts`
Verification: `src/components/chat/chat-question-request.test.tsx`, `src/components/chat/chat-question-lifetime.test.tsx`, `e2e/chat-chat-question.spec.ts`, `src/components/chat/chat-retained-inputs.test.tsx`

### UIC-CHAT-32.8 - Refused requests

When `onSubmit` or `onDismiss` throws or its promise rejects, the card shall keep every option chosen, every word typed (Other's included) and the question shown, and show why in an [Inline Error](INLINE-ERROR.md) (`ui-chat-question__error`, an assertive alert) before the actions: the error's message, else the provider's `questionSubmitFailed` string for answers or the common `actionFailed` string for a dismissal. The actions are available again, so the reader can retry; the message stays until the next request.

Implementation: `src/components/chat/chat-card-request.ts`, `src/components/chat/chat-question-pending.tsx`, `src/core/strings/chat-question.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-question-request.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-32.9 - Read-only card

A pending card without `onSubmit` shall be read-only: its options and fields show without taking changes (`data-readonly`, `aria-readonly`, `readonly`), a field asks for no answer, Enter does nothing and there is no Submit. A stepped read-only card offers Next on every question but the last, so the reader can read each question. A card with one question and no `onDismiss` draws no actions.

Implementation: `src/components/chat/chat-question-pending.tsx`, `src/components/chat/chat-question-choices.tsx`, `src/components/chat/chat-question-fields.tsx`
Verification: `src/components/chat/chat-question-request.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-32.10 - Scope

The reader's drafts, the question shown and the card's requests shall belong to the card's `id` while it is pending. A card that changes `id` starts afresh with no drafts, the first question and no request; a request that settles after the card changed `id`, left `pending` or unmounted changes nothing, so it never marks, fails or unlocks another card.

Implementation: `src/components/chat/chat-card-request.ts`, `src/components/chat/chat-question.tsx`
Verification: `src/components/chat/chat-question-request.test.tsx`

## UIC-CHAT-33 - Several questions

### UIC-CHAT-33.1 - Tabs

A pending card shall show one question at a time, starting with the first, in a [Tabs](TABS.md) family (`ui-chat-question__tabs`, small): a tab list named by the provider's `questionSteps` string with one tab (`ui-chat-question__tab`) per question, labelled by its `header`, or `questionStep` from its position when it has none, then the counter (`ui-chat-question__progress`), then the shown question in the selected tab's panel (`ui-chat-question__panel`). The shown question's tab is selected (`data-selected`, `aria-selected="true"`). The tabs keep one tab stop: the arrow keys, Home and End move to a tab and show its question at once. A tab list that does not fit scrolls, with scroll buttons at an edge that hides tabs (UIC-TABS-2.7), keeping the selected tab in view. A card with one question shows one tab and the counter "1/1" too. When questions change, the card keeps the active question and drafts by id. If the active question disappears, the first remaining question becomes active. When removal leaves focus on the page, focus moves from the removed tab or panel to the selected tab, or to Dismiss if it is available and no questions remain. An empty card has no tab list or panel.

Implementation: `src/components/chat/chat-question-tabs.tsx`, `src/components/chat/chat-question-pending.tsx`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-question-tabs.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-33.2 - Counter

The counter shall follow the tab list on its row and show the shown question's position and the number of questions through the provider's `questionCounter` string ("2/3"), hidden from assistive technology, which reads `questionProgress` ("Question 2 of 3") instead. When questions move, the counter reflects the active question's new position. An empty card has no counter.

Implementation: `src/components/chat/chat-question-tabs.tsx`, `src/core/strings/chat-question.ts`
Verification: `src/components/chat/chat-question-tabs.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-33.3 - Choosing a question

Pressing any question's tab, at any time, shall show that question, answered or not and wherever it sits: the tabs never wait for an answer, and stay usable while the card is read-only or a request runs, so the reader can look through the questions. Focus stays on the tab, and the reader's choices and words are kept for every question.

Implementation: `src/components/chat/chat-question-tabs.tsx`, `src/components/chat/chat-question-pending.tsx`
Verification: `src/components/chat/chat-question-tabs.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-33.4 - Answered tabs

Every answered question's tab shall publish `data-answered` and take the provider's `questionAnsweredTab` string ("Answered") as its accessible description. `answeredMark` chooses what else marks it: `icon` (the default) draws a check glyph before the label (the tab's `ui-tabs__icon`); `style` draws nothing more, leaving `data-answered`, with the root's `data-answered-mark="style"`, to the stylesheet. `ChatParts` takes it as `questionAnsweredMark` for its question parts, and `Chat` passes it on.

Implementation: `src/components/chat/chat-question-tabs.tsx`, `src/components/chat/chat-question.tsx`, `src/components/chat/chat-part-view.tsx`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-question-tabs.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-33.5 - Back and Next

Within full Chat, pending answer drafts and the current step shall be retained across virtual unmounts, scoped to conversation, message and part identity. Standalone ChatQuestion keeps local drafts.

A card with more than one question shall draw a Back [Button](BUTTON.md) (`ui-chat-question__back`, the provider's `back` string) on every question but the first, and a primary Next button (`ui-chat-question__next`, `next`) on every question but the last, where Submit takes its place. Next is unavailable but focusable (`aria-disabled="true"`) while the shown question has no answer and hints why in a tooltip (`questionAnswerToContinue`). Back and Next select the tab of the question they show. The reader's choices and words are kept when they step back and forth.

Implementation: `src/components/chat/chat-question-pending.tsx`
Verification: `src/components/chat/chat-question-pending.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-33.6 - Focus on step

Stepping to another question by Back, Next or Enter shall move focus to that question's answer: its chosen radio, else its first radio, checkbox or text field, so the reader answers each question from the keyboard without searching for it. Choosing a question by its tab leaves focus on the tab.

Implementation: `src/components/chat/chat-question-pending.tsx`
Verification: `src/components/chat/chat-question-pending.test.tsx`, `e2e/chat-chat-question.spec.ts`

## UIC-CHAT-34 - Status

### UIC-CHAT-34.1 - Answered

An `answered` card shall collapse to a description list (`ui-chat-question__summary`) of `ui-chat-question__summary-item` groups, one per question, each holding the question's title (`ui-chat-question__summary-question`, a term) and what the reader answered from `answers` (`ui-chat-question__summary-answer`, its definition). An answer is a list (`ui-chat-question__summary-choices`) with one item (`ui-chat-question__summary-choice`) per chosen option in offered order and then one for the words given for Other or for a `none` question. Each item holds the option's label or the words (`ui-chat-question__summary-label`), the option's description as in [UIC-CHAT-31.6](#uic-chat-316---options) (`ui-chat-question__summary-description`) when it has one, and a decorative check glyph (`ui-chat-question__check`). Only the chosen options show. A question without an answer shows the provider's `questionNoAnswer` string instead of the list.

Implementation: `src/components/chat/chat-question-summary.tsx`, `src/components/chat/chat-question-model.ts`
Verification: `src/components/chat/chat-question.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-34.2 - Dismissed

A `dismissed` card shall collapse to its first question's text (`ui-chat-question__question`) and the provider's `questionDismissed` string in `ui-chat-question__status`.

Implementation: `src/components/chat/chat-question-summary.tsx`
Verification: `src/components/chat/chat-question.test.tsx`, `e2e/chat-chat-question.spec.ts`

### UIC-CHAT-34.3 - Announcement

A pending card shall hold a visually hidden polite status (`ui-chat-question__announcement`, `role="status"`) that receives the card's name (`questionAsked` with its first question and its question count) once, a frame after the card mounts, so the card is announced once without making it a live region.

Implementation: `src/components/chat/chat-question.tsx`, `src/core/strings/chat-question.ts`
Verification: `src/components/chat/chat-question.test.tsx`

## UIC-CHAT-35 - Strings and hooks

### UIC-CHAT-35.1 - Strings

Every string the card renders shall come from the provider: its own in `src/core/strings/chat-question.ts`, with counts and lists formed by functions, and `back`, `next`, `dismiss` and `actionFailed` from the common strings.

Implementation: `src/core/strings/chat-question.ts`, `src/core/strings.ts`
Verification: `src/components/chat/chat-question.test.tsx`

### UIC-CHAT-35.2 - Hooks and caller attributes

`ChatQuestion` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes to its root.

Implementation: `src/components/chat/chat-question.tsx`
Verification: `src/components/chat/chat-question.test.tsx`

## Chat Sources

`ChatSources` lists the sources an answer drew on, such as web pages or documents, collapsed behind a trigger that counts them ("Sources (3)"): a numbered list named by that count, each source's title (a [Link](LINK.md) when it has a URL), its site and a snippet, without favicons. `ChatCitation` is the inline numbered marker (`[1]`) that cites one of them in the answer's text: it links to the source and previews it in a [Hover Card](HOVER-CARD.md) on hover, keyboard focus and long press. `createCitationOverride` turns the `[n]` markers in a [Markdown](MARKDOWN.md) answer into citations ([UIC-MARKDOWN-2.8](MARKDOWN.md#uic-markdown-28---node-overrides)). Sources are numbered by their order: the first source is `[1]`.

## UIC-CHAT-36 - Sources list

### UIC-CHAT-36.1 - Labelled list

`ChatSources` shall render a `ui-chat-sources` root (React Aria `Disclosure`) holding a trigger button (`ui-chat-sources__trigger`) with a label (`ui-chat-sources__label`) that reads the provider's `chatSourcesLabel` string for the number of sources (`Sources (3)`) followed by the disclosure's indicator glyph (`ui-chat-sources__indicator`, pointing to the inline end while collapsed and down while open), then the panel (`ui-chat-sources__panel`, a `group` named by the trigger) holding an ordered list (`ui-chat-sources__list`) named by the label, with one `ui-chat-sources__item` per source in the order of `sources`, so each item's number is its citation number.

Implementation: `src/components/chat/chat-sources.tsx`, `src/core/strings/chat-sources.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-sources.test.tsx`, `e2e/chat-chat-sources.spec.ts`

### UIC-CHAT-36.2 - Source details

Each item shall show the source's `title` in `ui-chat-sources__title`: a [Link](LINK.md) to `url`, opening in a new tab when the URL names another site (absolute `http` or `https`, or `//host`), or plain text without a URL or with one that is not safe to open (`isSafeUrl`: relative or `http`, `https`, `mailto` or `tel`, as links from content are checked), since sources come from model output. Then its site in `ui-chat-sources__site`, `siteName` or else the host such a URL names, without `www.`, and its `snippet` in a `<p>` (`ui-chat-sources__snippet`). A part the source lacks is not rendered.

Implementation: `src/components/chat/chat-source-summary.tsx`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-sources.test.tsx`, `e2e/chat-chat-sources.spec.ts`

### UIC-CHAT-36.3 - Hooks and caller attributes

`ChatSources` shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes and `id` to its root.

Implementation: `src/components/chat/chat-sources.tsx`
Verification: `src/components/chat/chat-sources.test.tsx`

### UIC-CHAT-36.4 - Collapsed by default

`ChatSources` shall start collapsed, its list hidden, unless `defaultExpanded` is true. Pressing the trigger by pointer, touch, Enter or Space toggles the list; the trigger's `aria-expanded` follows it and the root publishes `data-expanded` while it is open. `isExpanded` controls the state, and `onExpandedChange` receives each state the reader requests, also while controlled.

Implementation: `src/components/chat/chat-sources.tsx`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-sources.test.tsx`, `e2e/chat-chat-sources.spec.ts`

## UIC-CHAT-37 - Citations

### UIC-CHAT-37.1 - Marker

`ChatCitation` shall render its `index` as `[n]` in a `ui-chat-citation__marker` span hidden from assistive technology, inside a `ui-chat-citation` trigger named by the provider's `chatCitationLabel` string with the number and the source's title (`Source 1: Lisbon weather`). With a `url`, the trigger is a [Link](LINK.md) to it, underlined on hover only (`underline="hover"`) and opening in a new tab (with Link's safe `rel` and new-tab text) when the URL is absolute `http` or `https`.

Implementation: `src/components/chat/chat-citation.tsx`, `src/core/strings/chat-sources.ts`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-citation.test.tsx`, `e2e/chat-chat-sources.spec.ts`

### UIC-CHAT-37.2 - Preview

The trigger shall open a [Hover Card](HOVER-CARD.md) (`ui-chat-citation__card`) after the pointer rests on it or keyboard focus reaches it, without moving focus, or on a long touch press, which moves focus into it ([UIC-HOVER-CARD-1.2](HOVER-CARD.md#uic-hover-card-12---opening)). The card is named by the source's title and shows it in `ui-chat-citation__title` (a link to the source when it has a URL), the site in `ui-chat-citation__site` and the snippet in `ui-chat-citation__snippet`, as a list item does ([UIC-CHAT-36.2](#uic-chat-362---source-details)). Tab from the trigger moves into the card; Escape closes it.

Implementation: `src/components/chat/chat-citation.tsx`, `src/components/chat/chat-source-summary.tsx`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-citation.test.tsx`, `e2e/chat-chat-sources.spec.ts`

### UIC-CHAT-37.3 - Source without a URL

For a source without a `url`, or with one that is not safe to open ([UIC-CHAT-36.2](#uic-chat-362---source-details)), the trigger shall be a bare [Button](BUTTON.md) instead of a link, and pressing it (by pointer, touch or keyboard) opens the card at once.

Implementation: `src/components/chat/chat-citation.tsx`
Verification: `src/components/chat/chat-citation.test.tsx`, `e2e/chat-chat-sources.spec.ts`

### UIC-CHAT-37.4 - Hooks and caller attributes

`ChatCitation` shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes and `id` to its trigger.

Implementation: `src/components/chat/chat-citation.tsx`
Verification: `src/components/chat/chat-citation.test.tsx`

## UIC-CHAT-38 - Markdown

### UIC-CHAT-38.1 - Citation override

`createCitationOverride(sources)` shall return a `renderNode` for [Markdown](MARKDOWN.md) that splits each text node at its markers, `[n]` or `[n, m, …]` for several, whose every number is between 1 and the number of sources, and draws each number as a `ChatCitation` of `sources[n - 1]`, the text between them through [Text Match](TEXT-MATCH.md). A marker with a number outside that range stays text, as do markers in code and markers inside a link or a task item's label (the `isInteractive` place [UIC-MARKDOWN-2.8](MARKDOWN.md#uic-markdown-28---node-overrides) reports), where a citation's link or button would nest in another interactive element; other nodes keep their default rendering. Server markup with such a marker therefore hydrates without a mismatch. Each repeated number, as in `[1, 1]`, produces its own citation with a distinct React key.

Implementation: `src/components/chat/markdown-citations.tsx`
Verification: `src/components/chat/markdown-citations.test.tsx`, `src/components/chat/markdown-citation-places.test.tsx`, `e2e/chat-chat-sources.spec.ts`, `src/components/chat/chat-text-part.test.tsx`, `e2e/chat-chat-parts.spec.ts`

## Chat Tool Call

`ChatToolCall` is one call of a tool by an assistant, shown in a conversation as a collapsible card built on [Disclosure](DISCLOSURE.md): a trigger with the call's status, label and duration, and a body with the arguments and result as formatted, copyable JSON, or a custom body the host draws for that tool. A failed call keeps its error in the body. A call that asks for the reader's approval shows what it will do with Approve, Deny (with an optional reason) and Always allow, each offered only when the host handles it, with keyboard shortcuts; once decided, the card keeps the decision. The card takes its data as plain props (`ChatToolCallData`): `id`, `name`, `label`, `target`, `kind`, `status`, `args`, `result`, `error`, `durationMs` and `approval`.

## UIC-CHAT-39 - Card

### UIC-CHAT-39.1 - Parts

`ChatToolCall` shall render a `ui-chat-tool-call` element whose `id` is the call's `id`, holding a [Disclosure](DISCLOSURE.md) (`ui-chat-tool-call__disclosure`) whose title heading (`ui-chat-tool-call__heading`) holds the trigger and whose panel (`ui-chat-tool-call__body`) holds the body ([UIC-CHAT-40](#uic-chat-40---body)). The trigger holds one [Trace](TRACE.md) line (`TraceLine`, whose `status` is `running` while the call runs, `pending` while it waits to run or for approval, `error` once it failed, and unset otherwise) holding a decorative status glyph (`ui-chat-tool-call__status-glyph`, in a `TraceIcon`) and then the summary (`ui-chat-tool-call__summary`), which holds, in order, the label (`ui-chat-tool-call__label`, also a `TraceTitle`), the `target` (`ui-chat-tool-call__target`, also a `TraceDescription`) when given, the status (`ui-chat-tool-call__status`), the duration (`ui-chat-tool-call__duration`) when `durationMs` is given, and the auto-approved badge (`ui-chat-tool-call__badge`) when it applies, separated by spaces, so the trigger's name reads the label, the target, the status, the duration and the badge, and a label too long for one line wraps inside the summary, beside the glyph. The error ([UIC-CHAT-40.5](#uic-chat-405---error)) and the approval ([UIC-CHAT-42](#uic-chat-42---approval)) follow the disclosure, outside its panel, so collapsing the card never hides them.

Implementation: `src/components/chat/chat-tool-call.tsx`, `src/components/chat/tool-call-parts.tsx`
Verification: `src/components/chat/chat-tool-call.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

### UIC-CHAT-39.2 - Label

The label shall be `label` when given, else one derived from `name`: its words split at underscores, hyphens, dots, slashes, colons, spaces and case changes, joined by spaces in lower case except words written in capitals, with the first letter in upper case (`search_recipes` and `searchRecipes` read `Search recipes`, `get_HTTP_status` reads `Get HTTP status`). A name with no words is the label as given. Splitting a name reads it in time linear in its length, a long name in capitals included.

Implementation: `src/components/chat/chat-tool-call.tsx`, `src/components/chat/format-tool-call.ts`
Verification: `src/components/chat/format-tool-call.test.ts`, `src/components/chat/chat-tool-call.test.tsx`

### UIC-CHAT-39.3 - Status

The root shall publish `status` as `data-status`: `pending`, `running`, `approval-requested`, `succeeded`, `failed`, `denied` or `cancelled`. The status shows as text from the provider's `toolCallStatus` (`Pending`, `Running`, `Needs approval`, `Done`, `Failed`, `Denied`, `Cancelled`), which is part of the trigger's name, beside a status glyph: `clock`, the library [Spinner](PROGRESS-BAR.md#uic-progress-bar-2---spinner) (also `ui-spinner`) or the kind's animated glyph ([UIC-CHAT-39.10](#uic-chat-3910---animated-glyphs)), `hand-raised`, the kind's glyph ([UIC-CHAT-39.7](#uic-chat-397---kind)), `error`, `no-symbol` and `x-circle` in that order. While a call is `running` its panel (`ui-chat-tool-call__body`) carries `aria-busy="true"`, not the root, which would hold back the decision's status ([UIC-CHAT-42.4](#uic-chat-424---decision)). A status the library does not know, as stored or streamed data can hold, reads as `pending`.

Implementation: `src/components/chat/chat-known-values.ts`, `src/components/chat/chat-tool-call.tsx`, `src/components/chat/tool-call-parts.tsx`, `src/core/strings/chat-tool.ts`, `src/core/glyphs.tsx`
Verification: `src/components/chat/chat-tool-call.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

### UIC-CHAT-39.4 - Duration

Given `durationMs`, the duration shall show in the provider's `toolCallDuration` short form (`350 ms`, `1.2 s`, `2 min 5 s`), hidden from assistive technology, beside its long form for assistive technology (`350 milliseconds`, `1.2 seconds`, `2 minutes 5 seconds`), visually hidden. The unit shall follow the value as rounded for display, so 59 950 ms reads `1 min` rather than `60 s`, and 119 600 ms reads `2 min` rather than `1 min 60 s`.

Implementation: `src/components/chat/tool-call-parts.tsx`, `src/core/strings/chat-tool.ts`
Verification: `src/components/chat/chat-tool-call.test.tsx`

### UIC-CHAT-39.5 - Auto-approved

When `approval.isAutoApproved` is set, the trigger shall show a small [Badge](BADGE.md) with the provider's `toolCallAutoApproved` string, and the root publishes `data-auto-approved`.

Implementation: `src/components/chat/chat-tool-call.tsx`, `src/components/chat/tool-call-parts.tsx`
Verification: `src/components/chat/chat-tool-call.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

### UIC-CHAT-39.6 - Hooks and caller attributes

`ChatToolCall` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes to its root; caller attributes never replace a hook attribute.

Implementation: `src/components/chat/chat-tool-call.tsx`
Verification: `src/components/chat/chat-tool-call.test.tsx`

### UIC-CHAT-39.7 - Kind

The root shall publish `kind`, what the call does, as `data-kind`: `read`, `edit`, `command`, `search`, `fetch` or `other` (the default). Once the call `succeeded`, its status glyph is the tool's ([UIC-CHAT-39.9](#uic-chat-399---tool-glyph-and-letter)), else its kind's: `book-open` for `read`, `file-document` for `edit`, `terminal`, `search`, `globe` and, for `other`, the letter glyph or `wrench`, so a finished call shows what it did. A group of steps sums its calls up by kind ([Chat Parts](CHAT.md#uic-chat-292---running-and-summary)). A kind the library does not know reads as `other`.

Implementation: `src/components/chat/chat-known-values.ts`, `src/components/chat/chat-tool-call.tsx`, `src/components/chat/tool-call-parts.tsx`, `src/core/glyphs.tsx`
Verification: `src/components/chat/chat-tool-call.test.tsx`, `e2e/chat-chat-parts.spec.ts`

### UIC-CHAT-39.8 - Variant

The root shall publish `variant` as `data-variant`: `card` (the default), a call shown on its own, or `row`, a quiet call among the steps of a reply. [Chat Parts](#uic-chat-272---tool-calls) draws every call as a `row` in a group of steps, so its state survives parts streamed after it and styles written for the row reach every call of a reply. The variant changes no content or behaviour. In the reference stylesheet a row's chevron is level with the first line of its label, and the label wraps only once it, its glyph and its chevron no longer fit in the column.

Implementation: `src/components/chat/chat-tool-call.tsx`, `labs/reference/chat.css`
Verification: `src/components/chat/chat-tool-call.test.tsx`, `e2e/chat-chat-parts.spec.ts`, `e2e/chat-chat-tool-call.spec.ts`

### UIC-CHAT-39.9 - Tool glyph and letter

Once a call `succeeded`, its status glyph shall be, in order of precedence: the `glyph` given for the tool (a `GlyphComponent`, also given by tool name through `toolGlyphs` on [Chat Parts](CHAT.md#uic-chat-275---tool-glyphs)); else the kind's still glyph for `read`, `edit`, `command`, `search` and `fetch` (the first frame of its animated glyph, [UIC-CHAT-39.10](#uic-chat-3910---animated-glyphs)); else, for `other`, a letter glyph; else `wrench`. The letter glyph is a decorative SVG on the glyphs' 24 by 24 view box, a rounded outline box with the letter inside, drawn in the current color with the glyphs' 1.5 stroke and the surrounding font, its baseline half a cap height (0.355 em) below the box's middle so capitals and digits sit centered, carrying `ui-glyph`, `ui-chat-tool-call__status-glyph`, `data-glyph="letter"` and the letter as `data-letter`. The letter is the leading letter ([UIC-INITIALS-2.1](INITIALS.md#uic-initials-21---first-letter-or-digit)) of `source`, what provides the tool, such as an integration named `OneDrive`, else of `name`; a source or name without a letter or a digit shows `wrench`. Before the call succeeds, the status glyph shows ([UIC-CHAT-39.3](#uic-chat-393---status)) whatever the tool's glyph.

Implementation: `src/components/chat/tool-call-parts.tsx`, `src/components/chat/tool-call-letter-glyph.tsx`, `src/utils/initials.ts`
Verification: `src/components/chat/chat-tool-call.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

### UIC-CHAT-39.10 - Animated glyphs

While a call is `running`, it shall show its kind's glyph animated, in place of the library spinner: `book-open` for `read` (an open book with one page lifted on the left, standing a little above the pages; the lifted page lands, three pages turn from right to left a moment apart and a new page rises back to the lifted pose, in a 3.54 s loop, the book's lines hidden behind the turning page), `file-document` for `edit` (a document with lines of text and no badge box breaks up into pixels, then assembles again from the top to the bottom, as if generated; the call still carries `file-document` as `data-glyph`), `terminal` (in a frame that fills the view box, the underscore blinks twice on the bottom line of an otherwise empty frame, three chunks of text scroll from the bottom to the top in three fast bursts a moment apart, and the caret and underscore come back from below after a blank space and hold still for 0.75 s, the whole loop lasting 1.725 s), `search` (blurred lines of text appear behind the magnifier, which shrinks toward them, moves around them with the lines sharp inside its lens, and grows back to its place as they fade), `globe` (the globe in its angled view, turning as its north-south lines sweep across its face, with short links that leap from open cells of its front face toward the viewer, swelling halfway, land on it again and show only while they travel, the globe's lines breaking around them) and `wrench` (the wrench shrinks a little, swings twice about its jaw as if turning a nut and grows back). Each is a decorative SVG on the glyphs' 24 by 24 view box with the 1.5 stroke in the current color, moved by SVG animation elements alone. It rests while it is out of view, so it costs the page nothing there, and goes on from where it stopped once it comes into view. It carries `ui-glyph`, `ui-chat-tool-call__status-glyph`, the kind's glyph name as `data-glyph` and `data-animated`; ids it uses are unique to each instance. The spinner stays when `animatesGlyph` is false (it defaults to `true`; `animatedToolGlyphs` on [Chat Parts](#uic-chat-275---tool-glyphs) and `Chat` passes it to every call), when the call has its own `glyph`, when the provider replaces the kind's still glyph by name (`edit` for an `edit` call, [UIC-PROVIDER-2.1](PROVIDER.md)), and while the reader asks for reduced motion. Once the call ends, its status glyph is still again ([UIC-CHAT-39.3](#uic-chat-393---status)). A kind's still glyph, once a call succeeded and leading a group of steps that ended ([UIC-CHAT-8.2](#uic-chat-82---running)), shall be the first frame of its animated glyph, the same SVG without its animation elements and without `data-animated` (the book with its page lifted for `read`, the document for `edit`), except for a kind whose still glyph the provider replaces.

Implementation: `src/components/chat/tool-call-parts.tsx`, `src/components/chat/tool-call-animated-glyphs.tsx`, `src/components/chat/tool-call-animated-glyph.tsx`, `src/components/chat/chat-tool-call.tsx`, `src/components/chat/chat-parts.tsx`
Verification: `src/components/chat/tool-call-animated-glyphs.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

## UIC-CHAT-40 - Body

### UIC-CHAT-40.1 - Arguments and result

The body shall show `args` and then `result`, each when defined, in a `ui-chat-tool-call__part` with `data-part` `arguments` or `result`: a `ui-chat-tool-call__part-header` holding the title (`ui-chat-tool-call__part-title`, the provider's `toolCallArguments` or `toolCallResult`) and its copy button, then the value as read-only text in a `<pre>` inside a [Scroll Region](SCROLL-REGION.md) (`ui-chat-tool-call__json`, scrolling on both axes) whose viewport is a focusable `group` labelled by the title, so a long value scrolls by keyboard. The `<pre>` carries `dir="ltr"`, so JSON keeps its order on a right-to-left page. The text is JSON indented by two spaces; a string holding a JSON object or array is re-indented from its own tokens, changing only white space, so every number, string and repeated key keeps its text (a large integer, `1.0`, `-0`, `1e2`), and any other string, malformed JSON included, shows as given, and a value JSON cannot hold (a cycle, a function) shows as `String(value)`.

Implementation: `src/components/chat/tool-call-parts.tsx`, `src/components/chat/format-tool-call.ts`
Verification: `src/components/chat/chat-tool-call.test.tsx`, `src/components/chat/format-tool-call.test.ts`, `e2e/chat-chat-tool-call.spec.ts`

### UIC-CHAT-40.2 - Copying

Each part's copy button (`ui-chat-tool-call__copy`, a [Copy Button](COPY-BUTTON.md)) shall copy the text the part shows and be named by the provider's `copyToolCallPart` from the part's title (`Copy arguments`, `Copy result`).

Implementation: `src/components/chat/tool-call-parts.tsx`
Verification: `src/components/chat/chat-tool-call.test.tsx`

### UIC-CHAT-40.3 - Custom body

`children` shall replace the arguments and result in the body, for a tool whose host draws its own view of the call, such as a forecast card for a weather tool.

Implementation: `src/components/chat/tool-call-parts.tsx`
Verification: `src/components/chat/chat-tool-call.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

### UIC-CHAT-40.4 - No details

Without `children`, `args` or `result`, the body shall show the provider's `toolCallNoDetails` string in `ui-chat-tool-call__empty`.

Implementation: `src/components/chat/tool-call-parts.tsx`
Verification: `src/components/chat/chat-tool-call.test.tsx`

### UIC-CHAT-40.5 - Error

A `failed` call with an `error` shall show the error in a `ui-chat-tool-call__error` element at the top of the body, before the arguments and result or the custom body, with a decorative `error` glyph. Like the rest of the body, it shows only while the card is expanded, so collapsing the card hides all of the error; the trigger keeps the label, the `error` status glyph and the `Failed` status.

Implementation: `src/components/chat/chat-tool-call.tsx`, `src/components/chat/tool-call-parts.tsx`
Verification: `src/components/chat/chat-tool-call.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

## UIC-CHAT-41 - Expansion

### UIC-CHAT-41.1 - Expanded state

Pressing the trigger shall toggle the body as [UIC-DISCLOSURE-1.2](DISCLOSURE.md#uic-disclosure-12---expanding-and-collapsing) does. Uncontrolled, the card follows its status, open while it is `approval-requested` and closed otherwise, until the reader toggles it; a `failed` call starts closed, whether it is loaded failed or fails while shown; from then on the reader's choice holds. `defaultExpanded` sets the state at first instead, and it then holds until the reader toggles it. The reader's choice belongs to the call's `id`: when the card shows another call, it follows that call's status again. `isExpanded` controls the state, and `onExpandedChange` receives each requested state, also while controlled.

Implementation: `src/components/chat/chat-tool-call.tsx`
Verification: `src/components/chat/chat-tool-call.test.tsx`, `src/components/chat/tool-call-identity.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

## UIC-CHAT-42 - Approval

### UIC-CHAT-42.1 - Request

While the call is `approval-requested` and `approval.decision` is unset, the approval is pending: after the disclosure, a `ui-chat-tool-call__approval` `group` labelled by its prompt (`ui-chat-tool-call__prompt`, the provider's `toolCallApprovalPrompt` from the label, `Allow “Search recipes”?`) shall hold a `ui-chat-tool-call__actions` row of small buttons (`ui-chat-tool-call__action`, with `data-action`), each only when its callback is given: Approve (`approve`, primary, the provider's `approve` string) calls `onApprove`; Deny (`deny`, the provider's `toolCallDeny`) opens the reason form ([UIC-CHAT-42.2](#uic-chat-422---deny-with-a-reason)); Always allow (`always`, the provider's `toolCallAlwaysAllow` from `approval.scopeLabel`, `Always allow in this conversation`) calls `onAlwaysAllow`. The body is open by default ([UIC-CHAT-41.1](#uic-chat-411---expanded-state)), so the reader sees what the tool will do.

Implementation: `src/components/chat/chat-tool-call.tsx`, `src/components/chat/tool-call-approval.tsx`, `src/core/strings/chat-tool.ts`
Verification: `src/components/chat/tool-call-approval.test.tsx`

### UIC-CHAT-42.2 - Deny with a reason

Within full Chat, an open denial form and its literal draft shall survive virtual unmounts by conversation, message and part identity. Remounting restores the form without taking focus. A decision or conversation change resets it; standalone cards keep local state.

Pressing Deny shall replace the buttons with a `ui-chat-tool-call__deny-form` holding a small (`size="sm"`) [Text Field](TEXT-FIELD.md) (`ui-chat-tool-call__reason`, labelled by the provider's `toolCallDenyReason`), which takes focus, then Send (the provider's `send`) and Cancel (`cancel`). The reference stylesheet sets the reason and its buttons on one row, the buttons on the field's line, wrapping when the card is narrow. Send, or Enter in the field, calls `onDeny` with the trimmed reason, or with no reason when it is blank, closes the form and moves focus to Deny. Cancel closes the form, forgets the reason and moves focus to Deny without calling `onDeny`. The form closes, forgetting the reason, when the approval stops being pending, so a later request starts with the buttons. The form and its reason belong to the call's `id`: when the card shows another call, it starts with the buttons and no reason, while updates to the same call keep the form, its reason and its focus. When the form closes this way while it holds focus, focus moves to Deny.

Implementation: `src/components/chat/tool-call-approval.tsx`, `src/components/chat/use-tool-call-approval.ts`, `src/components/chat/use-retained-state.ts`
Verification: `src/components/chat/tool-call-approval.test.tsx`, `src/components/chat/tool-call-identity.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`, `src/components/chat/chat-retained-inputs.test.tsx`, `src/components/chat/chat-retained-tools.test.tsx`

### UIC-CHAT-42.3 - Keyboard shortcuts

While the approval is pending and focus is anywhere in the card, Ctrl+Enter or Cmd+Enter shall call `onApprove`, or send the denial while the reason form is open, and Escape shall move focus to Deny, or cancel the open reason form. The card catches these keys before the focused control, so a focused button is not pressed by them; Escape with focus already on Deny (once Deny's tooltip, which keyboard focus opens, has closed on a first Escape), keys whose callback is missing and keys on a resolved approval go on to the page, so an enclosing transcript can take them. Approve publishes `Ctrl+Enter` and Deny `Escape` through the [Button](BUTTON.md)'s `shortcut` (`aria-keyshortcuts` and the tooltip's keys, [UIC-BUTTON-1.7](BUTTON.md#uic-button-17---keyboard-shortcut)) whenever they show, as a disabled command keeps its shortcut. A chord held down decides once: its repeated key presses do nothing. When a decision's callback returns a promise, the card takes no other decision until it settles, by button or by key, and its other actions are `aria-disabled` meanwhile; a card that leaves a virtualized transcript and comes back still waits, with the decision's button pending.

Implementation: `src/components/chat/chat-card-request.ts`, `src/components/chat/use-tool-call-approval.ts`, `src/components/chat/tool-call-approval.tsx`
Verification: `src/components/chat/use-tool-call-approval.test.tsx`, `src/components/chat/chat-retained-inputs.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

### UIC-CHAT-42.4 - Decision

Once `approval.decision` is set, whatever the status, the approval shall be resolved: the prompt leaves, the group publishes `data-decision` (`approved`, `denied` or `always`) and is labelled by the decision, which shows in a `ui-chat-tool-call__decision` status (`role="status"`, present while the approval shows, so a decision made while it is on the page is announced; inside a chat transcript it has no role and the transcript's live region announces the decision, since the message may turn busy in the same update) as the provider's `toolCallDecision`: `Approved`, `Denied`, `Denied: <reason>` with `approval.reason`, or `Always allowed`. The keyboard shortcuts stop working. A call that leaves `approval-requested` without a decision shows no approval.

Implementation: `src/components/chat/tool-call-approval.tsx`, `src/core/strings/chat-tool.ts`
Verification: `src/components/chat/tool-call-approval.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

### UIC-CHAT-42.5 - Focus across changes

When the approval resolves while focus is inside it, its buttons shall stay, the same elements with `aria-disabled="true"`, until focus moves to another element outside the approval, so the reader keeps their place and can read the buttons they had; otherwise a resolved approval shows only its decision. When the approval leaves the card while focus is inside it, focus moves to the card's trigger.

Implementation: `src/components/chat/tool-call-approval.tsx`
Verification: `src/components/chat/tool-call-approval.test.tsx`, `e2e/chat-chat-tool-call.spec.ts`

## UIC-CHAT-43 - Composable assistant chat

### UIC-CHAT-43.1 - Thread and prompt

The [assistant thread lab](../labs/assistant-chat.html) shall compose a named `MessageScroller` with an end-aligned `Bubble` for the reader's question and a plain `Message` with `ChatParts` and a reply action for the assistant. An empty conversation shows its welcome until the first message. A native form with `InputGroupTextarea` submits one prompt per send, uses Send and Stop controls, and stays outside the viewport. With `scrollMode="anchor"` on its `MessageScrollerProvider`, the sent prompt anchors before the streamed reply fills the available space, then the scroller follows the reply to its end. Starting a new conversation resets the thread and draft.

Implementation: `labs/src/assistant-chat.lab.tsx`, `labs/src/assistant-chat-cases.tsx`, `labs/src/assistant-chat-data.ts`
Verification: `e2e/assistant-chat.spec.ts`

### UIC-CHAT-43.2 - Reading during a reply

The history example shall keep visible messages in place when the host prepends older ones. Reader scrolling releases the anchor and following, so later chunks do not take the reader away from older messages. Jump to latest returns to the end and resumes following.

Implementation: `labs/src/assistant-chat-cases.tsx`, `labs/src/assistant-chat-data.ts`, `src/components/message-scroller/scroller-runtime.ts`
Verification: `e2e/assistant-chat.spec.ts`

### UIC-CHAT-43.3 - Inline responses

An assistant reply that waits for tool approval shall leave its approval operable while the run is still active. Answering the request lets the same reply continue in place. This is separate from whether the scroller has a completed arrival to announce.

Implementation: `labs/src/assistant-chat-cases.tsx`, `labs/src/assistant-chat-data.ts`
Verification: `e2e/assistant-chat.spec.ts`

### UIC-CHAT-43.4 - Reply scrolling

The [reply scrolling lab](../labs/chat-reply-scroll.html) shall show assistant chats driven by `useChatController` that start idle at the bottom of earlier turns, with buttons that send for a short, medium or long reply and steer while one streams, and a readout of the scroll position, the furthest position and the space kept below. It covers an idle chat with a virtualized and a plain history, scrolling up and back down, steering and queued replies, a reply taller than the view, a first turn, a short view and `follow` for comparison ([UIC-CHAT-TRANSCRIPT-1.5](CHAT-TRANSCRIPT.md#uic-chat-transcript-15---anchoring-the-readers-message)).

Implementation: `labs/src/chat-reply-scroll.lab.tsx`
Verification: `e2e/chat-reply-scroll.spec.ts`

## Chat Approval Picker

`ChatApprovalPicker` is a compact composer control showing how much an assistant may do without asking, and a menu to change it. The levels are the host's own (`ChatApprovalLevel`): any number, each with its `id`, `label`, `description` and `icon`, and whether a chat controller approves tool calls at that level on its own (`autoApproves`). It builds on [Button](BUTTON.md) and the [Menu](MENU.md) family (`MenuTrigger`, `MenuPopover`, `Menu`, `MenuSection`, `MenuItem`), and looks like the [model picker](#chat-model-picker). The level is controlled (`level`, `onLevelChange`) or held (`defaultLevel`); a host places it among a [Message Composer](MESSAGE-COMPOSER.md)'s controls, [Chat](CHAT.md) places it from the composer's `approvalPicker` ([UIC-CHAT-3.16](#uic-chat-316---approval-picker)), and a [chat controller](#uic-chat-1212---approval-levels) keeps the level and applies it.

## UIC-CHAT-44 - Approval trigger

### UIC-CHAT-44.1 - Entry point

`ChatApprovalPicker` and its types (`ChatApprovalPickerProps`, `ChatApprovalLevel`) shall be exported from the package root and from `@flamboyantengineer/ui-components/chat/approval-picker`.

Implementation: `src/components/chat/approval-picker.ts`, `src/index.ts`
Verification: `src/components/chat/chat-approval-picker.test.tsx`

### UIC-CHAT-44.2 - Trigger

`ChatApprovalPicker` shall render one small `ghost` [Button](BUTTON.md) carrying the `ui-chat-approval-picker` root, starting with the level in force's `icon` when it has one, then its `label` (`ui-chat-approval-picker__level`), and ending with a `chevron-down` glyph. The button is named by the provider string `chatApprovalTrigger` from what the choice is called (`label`, else the provider string `chatApproval`, "Approval") and the level's label ("Approval: Ask first"), hinted in a tooltip by the level's description (its name without one), and reports the menu in `aria-haspopup` and `aria-expanded`. Without levels it renders nothing.

Implementation: `src/components/chat/chat-approval-picker.tsx`, `src/core/strings/chat-approval-picker.ts`
Verification: `src/components/chat/chat-approval-picker.test.tsx`, `e2e/chat-approval-picker.spec.ts`

### UIC-CHAT-44.3 - Disabled

With `isDisabled`, or inside a disabled composer, the trigger shall be disabled (`data-disabled`) and the menu shall not open; becoming disabled closes an open menu, and its levels choose nothing meanwhile. Disabled on its own the trigger stays focusable (`aria-disabled`), while a disabled composer disables it natively with its other controls.

Implementation: `src/components/chat/chat-approval-picker.tsx`
Verification: `src/components/chat/chat-approval-picker.test.tsx`

### UIC-CHAT-44.4 - In a composer

Among a composer's controls ([UIC-MESSAGE-COMPOSER-6](MESSAGE-COMPOSER.md#uic-message-composer-6---controls)), the trigger shall be disabled while the composer is. While the composer is compact the root publishes `data-compact` and the trigger drops its chevron but keeps the level's label, unlike the other controls, so that the reader always sees what the assistant may do.

Implementation: `src/components/chat/chat-approval-picker.tsx`
Verification: `src/components/chat/chat-approval-picker.test.tsx`

### UIC-CHAT-44.5 - Hooks, strings and caller attributes

`ChatApprovalPicker` shall carry the hooks below, append the caller's `className` and forward `id` and caller `data-*` attributes to its root. Its strings come from the provider (`src/core/strings/chat-approval-picker.ts`).

Implementation: `src/components/chat/chat-approval-picker.tsx`, `src/core/strings/chat-approval-picker.ts`
Verification: `src/components/chat/chat-approval-picker.test.tsx`

## UIC-CHAT-45 - Approval menu

### UIC-CHAT-45.1 - Levels

Pressing the trigger shall open a menu (`ui-chat-approval-picker__menu`, also `ui-menu`) in a [Menu Popover](MENU.md#uic-menu-43---popover) above the trigger's start, labelled by the trigger, holding a single-selection section titled by what the choice is called, with an item per level in the host's order: its icon, label and description, the level in force checked.

Implementation: `src/components/chat/chat-approval-picker.tsx`
Verification: `src/components/chat/chat-approval-picker.test.tsx`, `e2e/chat-approval-picker.spec.ts`

### UIC-CHAT-45.2 - Choosing

Choosing another level shall call `onLevelChange` with its id, put it in force while uncontrolled, and close the menu; choosing the level in force closes the menu and reports nothing; Escape or a press outside closes it.

Implementation: `src/components/chat/chat-approval-picker.tsx`
Verification: `src/components/chat/chat-approval-picker.test.tsx`

### UIC-CHAT-45.3 - Unavailable levels

A level with `isDisabled` shall show its `disabledReason` in place of its description (its description without one), stay reachable by the arrow keys and choose nothing.

Implementation: `src/components/chat/chat-approval-picker.tsx`
Verification: `src/components/chat/chat-approval-picker.test.tsx`

### UIC-CHAT-45.4 - Level in force

The level in force shall be `level` (or the held choice, from `defaultLevel`) while it is listed, also when it is unavailable; else the first available level; else the first.

Implementation: `src/components/chat/chat-approval-picker.tsx`
Verification: `src/components/chat/chat-approval-picker.test.tsx`

## UIC-CHAT-46 - Seen messages and tool calls

### UIC-CHAT-46.1 - Seen position

`ChatSeen` shall say how far the reader has seen a conversation, as plain data a host can store: every message up to `messageId`, and of that message whether its content had arrived (`hasContent`) and how many of its tool calls (`toolCalls`), with its `createdAt` to place the position once the message is gone, as an instant (UIC-CHAT-46.2). `markChatSeen(messages, throughId, seen?)` gives the position once the reader has seen the message `throughId` with everything it holds now and every message before it; it never moves back, so a `seen` on a later message, or on the same message with more seen, stays, and an id that is not among the messages leaves `seen` as it was. `markAllChatSeen(messages, seen?)` marks through the last message. `isSameChatSeen` compares two positions.

Implementation: `src/components/chat/chat-seen.ts`
Verification: `src/components/chat/chat-seen.test.ts`

### UIC-CHAT-46.2 - Unseen messages and tool calls

`listUnseenChatItems(messages, seen, { currentUserId })` shall list, oldest first, what the reader has not seen past `seen` (everything without one), each as a `ChatUnseenItem` of a `kind`, `messageId`, `authorId` and, for a tool call, `toolCallId`: a `message` for a message whose content (any part but a tool call, reasoning or blank text) is unseen, and a `tool-call` for each unseen tool call part, so a host can tell new messages from new tool calls and badge either or both. A reply seen while it held only tool calls, or nothing yet, turns unseen once its text arrives; a tool call added to a seen message is unseen. The reader's own messages, system notices (no author) and deleted messages hold nothing unseen. When the seen message is gone, the messages written after its `createdAt` are unseen, compared as instants, so offsets and fractions of a second count (`09:00Z` is after `10:05+02:00`); a time that does not read as one compares as text. `countUnseenChatItems` counts them as `{ messages, toolCalls }`, and `countChatItems` counts a list already filtered.

Implementation: `src/components/chat/chat-seen.ts`
Verification: `src/components/chat/chat-seen.test.ts`

### UIC-CHAT-46.3 - The chat moves the position on

With `onSeenChange`, `Chat` shall call it with a new position whenever the reader sees more: the newest message the transcript reports in view ([UIC-CHAT-TRANSCRIPT-4.7](CHAT-TRANSCRIPT.md#uic-chat-transcript-47---view-reports)) is marked seen with everything it holds, and again as that message fills in with text or tool calls while it stays in view, so a reply streaming at the bottom of a shown chat stays seen. `seen` is the position it moves on from, never back. While the chat is hidden (a tab or dock pane not selected, a collapsed panel, a hidden `Activity`, a background page, an inert log) or unmounted, nothing is marked, so what arrives counts as unseen until the reader shows it again. Without `onSeenChange` the chat reports nothing.

Implementation: `src/components/chat/chat.tsx`, `src/components/chat/use-chat-seen.ts`
Verification: `src/components/chat/use-chat-seen.test.tsx`

### UIC-CHAT-46.4 - Seen state for a host

`useChatSeen({ messages, currentUserId, defaultSeen, onSeenChange, onUnseen })` shall keep the position for a host, wherever the chat is shown, and return `seen` and `onSeenChange` to pass to the `Chat`, `unseen` (the items of UIC-CHAT-46.2, to filter by `kind`), `count` (`{ messages, toolCalls }`, for a tab's count such as a [Dock Panel](DOCK-PANEL.md) pane's `count`) and `markAllSeen`. `defaultSeen` starts from a stored position, or `null` from nothing seen; without it, the first messages the hook gets (the history, once there is any) count as seen. `onSeenChange` hears each new position, to store it. `onUnseen` is called with what has just arrived unseen, oldest first, each item once, as a hook for a notification; what was already unseen when the hook started is not reported.

Implementation: `src/components/chat/use-chat-seen.ts`
Verification: `src/components/chat/use-chat-seen.test.tsx`

### UIC-CHAT-46.5 - Lab

The [seen messages lab](../labs/chat-seen.html) shall show a dock panel of assistant chats that keep working in the background, each pane's tab counting what the reader has not seen, with a filter for which kinds the counts include (messages, tool calls or both), a log of the notifications `onUnseen` would raise, and a Mark all as read command.

Implementation: `labs/src/chat-seen.lab.tsx`
Verification: `e2e/chat-seen.spec.ts`

## UIC-CHAT-47 - Compaction

### UIC-CHAT-47.1 - Mark

`ChatCompaction` shall mark the place where the conversation so far was condensed, because it had outgrown what the model reads at once: a `ui-chat-compaction` root that a stylesheet draws as a line across the chat, as a date separator is drawn ([UIC-CHAT-TRANSCRIPT-5.2](CHAT-TRANSCRIPT.md)), around a decorative glyph (`ui-chat-compaction__glyph`) or busy indicator (`ui-chat-compaction__spinner`) and its words (`ui-chat-compaction__text`), extra-small, muted and medium in the reference stylesheet, cut with an ellipsis where they do not fit. The root publishes `status` as `data-status`. `running` shows the busy indicator and the provider string `chatCompacting` ("Compacting the conversation…"), which the reference stylesheet shimmers as it does the status line; `complete` the `compaction` glyph and `chatCompacted` ("Conversation compacted"), or, when `tokensBefore` and `tokensAfter` are both given, `chatCompactedTokens` with them in the locale's short form ("Conversation compacted · 182K to 24K tokens"); `stopped` the `stop` glyph and `chatCompactionStopped`; `failed` the `warning` glyph and `chatCompactionFailed`. A status the library does not know, as stored or streamed data can hold, shows as `complete`.

Implementation: `src/components/chat/chat-compaction.tsx`, `src/components/chat/chat-known-values.ts`, `src/core/strings/chat-activity.ts`, `src/core/view-glyphs.tsx`
Verification: `src/components/chat/chat-compaction.test.tsx`, `e2e/chat-chat-activity.spec.ts`

### UIC-CHAT-47.2 - Status

The mark shall be a polite status (`role="status"`) named by its words, busy (`aria-busy`) while it runs, so its outcome is heard when it changes. Reduced motion and forced colors still the shimmer.

Implementation: `src/components/chat/chat-compaction.tsx`
Verification: `src/components/chat/chat-compaction.test.tsx`

### UIC-CHAT-47.3 - In a reply

A compaction part (`ChatCompactionPart`: `type: 'compaction'`, `id`, `status`, `tokensBefore?`, `tokensAfter?`) shall render as `ChatCompaction` in its place among the reply's parts. It ends a group of steps, as any part but reasoning and tool calls does, and a `standard` chat leaves it out with the assistant's other work ([UIC-CHAT-1.11](#uic-chat-111---presets)). While a running compaction is the reply's latest part the reply shows no thinking line, since the mark says itself that it runs; once it ended, the line shows again until more comes ([UIC-CHAT-4.2](#uic-chat-42---thinking)).

Implementation: `src/components/chat/chat-part-view.tsx`, `src/components/chat/chat-model.ts`, `src/components/chat/chat-preset.ts`
Verification: `src/components/chat/chat-compaction.test.tsx`, `src/components/chat/chat-model.test.ts`, `src/components/chat/chat-preset.test.tsx`

### UIC-CHAT-47.4 - Hooks and caller attributes

`ChatCompaction` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes and `id` to its root.

Implementation: `src/components/chat/chat-compaction.tsx`
Verification: `src/components/chat/chat-compaction.test.tsx`

## Hooks

| Hook                                        | Kind      | Values                                                                                   | Meaning                                                                                                    |
| ------------------------------------------- | --------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `ui-chat`                                   | root      |                                                                                          | The conversation.                                                                                          |
| `ui-chat__search-toggle`                    | slot      |                                                                                          | The header's search button (also `ui-button`).                                                             |
| `ui-chat__settings`                         | slot      |                                                                                          | The header's AI settings button (also `ui-button`).                                                        |
| `ui-chat__history`                          | slot      |                                                                                          | The header's history button (also `ui-button`).                                                            |
| `ui-chat__history-menu`                     | slot      |                                                                                          | The history menu's panel (also `ui-popover`), as wide as the header.                                       |
| `ui-chat__history-search`                   | slot      |                                                                                          | The history menu's search field.                                                                           |
| `ui-chat__history-search-icon`              | slot      |                                                                                          | The search field's magnifying glass.                                                                       |
| `ui-chat__history-search-input`             | slot      |                                                                                          | The search field's input (`type="search"`).                                                                |
| `ui-chat__history-list`                     | slot      |                                                                                          | The list of recent conversations (a `listbox`).                                                            |
| `ui-chat__history-item`                     | slot      |                                                                                          | One conversation (an `option`, `data-selected` on the current one, `data-focused` on the highlighted one). |
| `ui-chat__history-title`                    | slot      |                                                                                          | A conversation's title, on one line.                                                                       |
| `ui-chat__history-time`                     | slot      |                                                                                          | A conversation's age, after its title.                                                                     |
| `ui-chat__history-empty`                    | slot      |                                                                                          | The message of an empty list or search.                                                                    |
| `ui-chat__new-chat`                         | slot      |                                                                                          | The header's New chat button (also `ui-button`).                                                           |
| `ui-chat__search`                           | slot      |                                                                                          | The search bar under the header (also `ui-find-bar`).                                                      |
| `ui-chat__transcript`                       | slot      |                                                                                          | The transcript (also `ui-chat-transcript`).                                                                |
| `ui-chat__typing`                           | slot      |                                                                                          | Who is typing (also `ui-chat-typing-indicator`).                                                           |
| `ui-chat__status`                           | slot      |                                                                                          | In a reply: what the assistant is thinking or doing (also `ui-chat-status-line`).                          |
| `ui-chat__queue`                            | slot      |                                                                                          | The queue of follow-ups above the composer.                                                                |
| `ui-chat__queue-label`                      | slot      |                                                                                          | The queue's label, with its count.                                                                         |
| `ui-chat__queue-list`                       | slot      |                                                                                          | The ordered list of queued messages.                                                                       |
| `ui-chat__queue-item`                       | slot      |                                                                                          | One queued message.                                                                                        |
| `ui-chat__queue-text`                       | slot      |                                                                                          | A queued message's text.                                                                                   |
| `ui-chat__queue-attachments`                | slot      |                                                                                          | A queued message's files (also `ui-attachment-list`).                                                      |
| `ui-chat__queue-steer`                      | slot      |                                                                                          | Send a queued message into the conversation now (also `ui-button`).                                        |
| `ui-chat__queue-edit`                       | slot      |                                                                                          | Edit a queued message (also `ui-button`).                                                                  |
| `ui-chat__queue-remove`                     | slot      |                                                                                          | Remove a queued message (also `ui-button`).                                                                |
| `ui-chat__progress`                         | slot      |                                                                                          | What the chat waits for the host to accept, a polite live region.                                          |
| `ui-chat__progress-icon`                    | slot      |                                                                                          | The progress line's clock, spinner or host icon.                                                           |
| `ui-chat__progress-label`                   | slot      |                                                                                          | The progress line's text, such as "Sending…".                                                              |
| `ui-chat__composer`                         | slot      |                                                                                          | The composer (also `ui-message-composer`).                                                                 |
| `ui-chat__disclaimer`                       | slot      |                                                                                          | The caller's disclaimer under the composer.                                                                |
| `ui-chat__voice-turns`                      | slot      |                                                                                          | The turns being spoken under the messages (also `ui-chat-voice-turns`).                                    |
| `ui-chat__voice-bar`                        | slot      |                                                                                          | The voice bar over the composer (also `ui-chat-voice-bar`).                                                |
| `ui-chat__voice-start`                      | slot      |                                                                                          | The composer's Start voice button (also `ui-chat-voice-start`).                                            |
| `ui-chat__session-info-panel`               | slot      |                                                                                          | The popover of the session's details (also `ui-popover`).                                                  |
| `ui-chat__session-info-list`                | slot      |                                                                                          | The list of the session's details (also `ui-description-list`).                                            |
| `ui-chat__banner`                           | slot      |                                                                                          | The reply or edit banner's text, inside the composer's banner.                                             |
| `ui-chat__banner-label`                     | slot      |                                                                                          | What the banner is about: replying, or editing.                                                            |
| `ui-chat__banner-cancel`                    | slot      |                                                                                          | Cancel reply (also `ui-button`).                                                                           |
| `data-editing`                              | state     | `true`                                                                                   | On a queued message the composer edits.                                                                    |
| `data-steering`                             | state     | `true`                                                                                   | On a queued message whose steer the host has not accepted yet.                                             |
| `data-action`                               | state     | `send`, `queue`, `steer`, `save`, `remove`                                               | On the progress line while it shows: what it waits for.                                                    |
| `data-virtualized`                          | state     | `true`                                                                                   | On the history menu’s list: only the rows in view are drawn.                                               |
| `ui-chat-header`                            | root      |                                                                                          | The header.                                                                                                |
| `ui-chat-header__avatar`                    | slot      |                                                                                          | The participants' avatar or avatar group.                                                                  |
| `ui-chat-header__text`                      | slot      |                                                                                          | The title and the status line.                                                                             |
| `ui-chat-header__title`                     | slot      |                                                                                          | The title, a heading.                                                                                      |
| `ui-chat-header__status`                    | slot      |                                                                                          | Who is typing, or what the assistant is doing.                                                             |
| `ui-chat-header__actions`                   | slot      |                                                                                          | The search button and the host's controls.                                                                 |
| `ui-chat__compose`                          | slot      |                                                                                          | The queue and composer surface.                                                                            |
| `ui-chat__queue-handle`                     | slot      |                                                                                          | Queue reorder handle.                                                                                      |
| `ui-chat__queue-menu`                       | slot      |                                                                                          | Queue action menu trigger.                                                                                 |
| `data-dragging`                             | state     | `true`                                                                                   | A queued row being dragged.                                                                                |
| `data-drop-position`                        | attribute | `before`, `after`                                                                        | A queued row accepting a drop.                                                                             |
| `ui-chat-reasoning`                         | root      |                                                                                          | Reasoning's disclosure `<div>` (React Aria `Disclosure`).                                                  |
| `ui-chat-reasoning__trigger`                | slot      |                                                                                          | The trigger button.                                                                                        |
| `ui-chat-reasoning__label`                  | slot      |                                                                                          | The label: "Thinking…" or how long it took.                                                                |
| `ui-chat-reasoning__spinner`                | slot      |                                                                                          | The decorative busy indicator while it streams, with `showSpinner`.                                        |
| `ui-chat-reasoning__panel`                  | slot      |                                                                                          | The panel (React Aria `DisclosurePanel`).                                                                  |
| `ui-chat-reasoning__text`                   | slot      |                                                                                          | The reasoning text (also `ui-markdown` in the Markdown format).                                            |
| `ui-chat-steps`                             | root      |                                                                                          | A group of steps' disclosure `<div>` (React Aria `Disclosure`).                                            |
| `ui-chat-steps__trigger`                    | slot      |                                                                                          | The trigger button.                                                                                        |
| `ui-chat-steps__glyph`                      | slot      |                                                                                          | The glyph of the first action's kind (also `ui-glyph`).                                                    |
| `ui-chat-steps__label`                      | slot      |                                                                                          | The label: "Working…" or what the run did.                                                                 |
| `ui-chat-steps__spinner`                    | slot      |                                                                                          | The decorative busy indicator while the run goes on.                                                       |
| `ui-chat-steps__panel`                      | slot      |                                                                                          | The panel holding the steps (React Aria `DisclosurePanel`).                                                |
| `ui-chat-plan`                              | root      |                                                                                          | A plan's `<div>`.                                                                                          |
| `ui-chat-plan__header`                      | slot      |                                                                                          | The title and the progress.                                                                                |
| `ui-chat-plan__title`                       | slot      |                                                                                          | The title.                                                                                                 |
| `ui-chat-plan__progress`                    | slot      |                                                                                          | How many steps are done.                                                                                   |
| `ui-chat-plan__list`                        | slot      |                                                                                          | The `<ol>` of steps.                                                                                       |
| `ui-chat-plan__step`                        | slot      |                                                                                          | A step's `<li>`.                                                                                           |
| `ui-chat-plan__glyph`                       | slot      |                                                                                          | A step's status glyph (also `ui-glyph`).                                                                   |
| `ui-chat-plan__spinner`                     | slot      |                                                                                          | The decorative busy indicator of the step in progress.                                                     |
| `ui-chat-plan__label`                       | slot      |                                                                                          | A step's label.                                                                                            |
| `ui-chat-compaction`                        | root      |                                                                                          | A compaction mark's `<div>` (`role="status"`).                                                             |
| `ui-chat-compaction__glyph`                 | slot      |                                                                                          | The settled status glyph (also `ui-glyph`).                                                                |
| `ui-chat-compaction__spinner`               | slot      |                                                                                          | The decorative busy indicator while it runs.                                                               |
| `ui-chat-compaction__text`                  | slot      |                                                                                          | What runs, or what came of it.                                                                             |
| `ui-chat-status-line`                       | root      |                                                                                          | The status line's `<div>`.                                                                                 |
| `ui-chat-status-line__spinner`              | slot      |                                                                                          | The decorative busy indicator, while writing or when `icon` is `true`.                                     |
| `ui-chat-status-line__icon`                 | slot      |                                                                                          | The caller's decorative icon, in place of the busy indicator.                                              |
| `ui-chat-status-line__text`                 | slot      |                                                                                          | What the assistant is thinking or doing.                                                                   |
| `data-status`                               | attribute | `streaming`, `complete`, `pending`, `in-progress`, `done`, `failed`, `skipped`           | On reasoning: whether it streams. On a plan step: where it stands.                                         |
| `data-status`                               | attribute | `running`, `complete`, `stopped`, `failed`                                               | On a compaction: where it stands.                                                                          |
| `data-format`                               | attribute | `markdown`, `plain`                                                                      | On reasoning: how its text renders.                                                                        |
| `data-running`                              | state     | `true`                                                                                   | On a group of steps: the run goes on.                                                                      |
| `data-activity`                             | attribute | `thinking`, `writing`                                                                    | On a status line: whether the assistant thinks or writes.                                                  |
| `data-expanded`                             | state     | `true`                                                                                   | On reasoning or a group of steps: the panel shows (React Aria).                                            |
| `data-focus-visible-within`                 | state     | `true`                                                                                   | On reasoning, a group of steps or their panel: keyboard focus inside (React Aria).                         |
| `data-hovered`                              | state     | `true`                                                                                   | On a trigger, while the pointer is over it (React Aria).                                                   |
| `data-pressed`                              | state     | `true`                                                                                   | On a trigger, while pressed (React Aria).                                                                  |
| `data-focused`                              | state     | `true`                                                                                   | On a trigger, while focused (React Aria).                                                                  |
| `data-focus-visible`                        | state     | `true`                                                                                   | On a trigger, while focused by keyboard (React Aria).                                                      |
| `ui-chat-list`                              | root      |                                                                                          | The list's frame.                                                                                          |
| `ui-chat-list__header`                      | slot      |                                                                                          | The New chat button and the search field.                                                                  |
| `ui-chat-list__search`                      | slot      |                                                                                          | The search field (also `ui-search-field`).                                                                 |
| `ui-chat-list__new`                         | slot      |                                                                                          | The New chat button (also `ui-button`).                                                                    |
| `ui-chat-list__body`                        | slot      |                                                                                          | The heading, the grid list and the Load more row.                                                          |
| `ui-chat-list__heading`                     | slot      |                                                                                          | The heading above the rows, which names the grid list.                                                     |
| `ui-chat-list__list`                        | slot      |                                                                                          | The grid list (`role="grid"`).                                                                             |
| `ui-chat-list__conversation`                | slot      |                                                                                          | A conversation row (`role="row"`).                                                                         |
| `ui-chat-list__avatar`                      | slot      |                                                                                          | The decorative icon, avatar with presence, or avatar group.                                                |
| `ui-chat-list__title`                       | slot      |                                                                                          | The title.                                                                                                 |
| `ui-chat-list__time`                        | slot      |                                                                                          | The time of the last message (also `ui-attribution`).                                                      |
| `ui-chat-list__preview`                     | slot      |                                                                                          | The last message, on one line.                                                                             |
| `ui-chat-list__muted`                       | slot      |                                                                                          | The muted mark (also `ui-icon`).                                                                           |
| `ui-chat-list__status`                      | slot      |                                                                                          | The host's status mark (also `ui-icon`).                                                                   |
| `ui-chat-list__activity`                    | slot      |                                                                                          | The dots showing a participant typing or working.                                                          |
| `ui-chat-list__activity-dot`                | slot      |                                                                                          | One of the activity's three dots.                                                                          |
| `ui-chat-list__unread`                      | slot      |                                                                                          | The unread count (also `ui-badge`).                                                                        |
| `ui-chat-list__empty`                       | slot      |                                                                                          | The empty or no-match notice.                                                                              |
| `ui-chat-list__skeleton`                    | slot      |                                                                                          | A placeholder row while loading.                                                                           |
| `ui-chat-list__skeleton-start`              | slot      |                                                                                          | A placeholder row's icon or avatar (also `ui-skeleton`).                                                   |
| `ui-chat-list__skeleton-text`               | slot      |                                                                                          | A placeholder row's lines (also `ui-skeleton-text`).                                                       |
| `ui-chat-list__load-more`                   | slot      |                                                                                          | The Load more row (also `ui-load-more`, `ui-button`).                                                      |
| `data-loading`                              | state     | `true`                                                                                   | On the root: the conversations are loading.                                                                |
| `data-loading-more`                         | state     | `true`                                                                                   | On the root: the next conversations are loading.                                                           |
| `data-loading-rows`                         | state     | `titles`, `icons`, `avatars`                                                             | On the root while loading: the placeholder rows' shape.                                                    |
| `data-has-more`                             | state     | `true`                                                                                   | On the root: more conversations can load (`onLoadMore`).                                                   |
| `data-edge-fades`                           | state     | `true`                                                                                   | On the root: the last rows fade (`showEdgeFades`).                                                         |
| `data-virtualized`                          | state     | `true`                                                                                   | On the grid list: only the rows in view are drawn.                                                         |
| `data-unread`                               | state     | `true`                                                                                   | On a row: it has unread messages.                                                                          |
| `data-muted`                                | state     | `true`                                                                                   | On a row: its notifications are off.                                                                       |
| `data-menu-open`                            | state     | `true`                                                                                   | On a row: its context menu is open.                                                                        |
| `data-selected`                             | state     | `true`                                                                                   | On a row: the selected conversation (React Aria).                                                          |
| `data-selection-mode`                       | state     | `single`                                                                                 | On a row: the list's selection mode (React Aria).                                                          |
| `data-hovered`                              | state     | `true`                                                                                   | On a row: under the pointer (React Aria).                                                                  |
| `data-pressed`                              | state     | `true`                                                                                   | On a row: being pressed (React Aria).                                                                      |
| `data-focused`                              | state     | `true`                                                                                   | On the grid list or a row: has focus (React Aria).                                                         |
| `data-focus-visible`                        | state     | `true`                                                                                   | On the grid list or a row: has keyboard focus (React Aria).                                                |
| `data-focus-visible-within`                 | state     | `true`                                                                                   | On a row: keyboard focus inside it (React Aria).                                                           |
| `data-empty`                                | state     | `true`                                                                                   | On the grid list: it has no rows (React Aria).                                                             |
| `data-layout`                               | state     | `stack`                                                                                  | On the grid list: its layout (React Aria).                                                                 |
| `data-orientation`                          | state     | `vertical`                                                                               | On the grid list: its orientation (React Aria).                                                            |
| `data-collection`                           | state     |                                                                                          | React Aria's collection marker, on the grid list and its rows.                                             |
| `data-key`                                  | state     |                                                                                          | On a row: opaque collection key (React Aria); not for styling.                                             |
| `ui-chat-message-actions`                   | root      |                                                                                          | The toolbar (`role="toolbar"`).                                                                            |
| `ui-chat-message-actions__copy`             | slot      |                                                                                          | Copy (also `ui-button`).                                                                                   |
| `ui-chat-message-actions__status`           | slot      |                                                                                          | The visually hidden status that reads the copy's outcome.                                                  |
| `ui-chat-message-actions__rating`           | slot      |                                                                                          | A rating toggle (also `ui-button`).                                                                        |
| `ui-chat-message-actions__reply`            | slot      |                                                                                          | Reply (also `ui-button`).                                                                                  |
| `ui-chat-message-actions__react`            | slot      |                                                                                          | React (also `ui-button`).                                                                                  |
| `ui-chat-message-actions__edit`             | slot      |                                                                                          | Edit (also `ui-button`).                                                                                   |
| `ui-chat-message-actions__delete`           | slot      |                                                                                          | Delete (also `ui-button`).                                                                                 |
| `ui-chat-message-actions__feedback`         | slot      |                                                                                          | The feedback details popover (also `ui-popover`).                                                          |
| `ui-chat-message-actions__reasons`          | slot      |                                                                                          | The group of reason chips.                                                                                 |
| `ui-chat-message-actions__reason`           | slot      |                                                                                          | A reason chip (also `ui-button`).                                                                          |
| `ui-chat-message-actions__comment`          | slot      |                                                                                          | The comment field (also `ui-text-field`).                                                                  |
| `ui-chat-message-actions__feedback-actions` | slot      |                                                                                          | Skip and Submit.                                                                                           |
| `ui-chat-message-actions__emoji-popover`    | slot      |                                                                                          | The popover holding the emoji picker.                                                                      |
| `data-open`                                 | state     | `true`                                                                                   | On the toolbar: an overlay of its commands is open.                                                        |
| `data-copied`                               | state     | `true`                                                                                   | On the toolbar: the last copy reached the clipboard, for two seconds.                                      |
| `data-orientation`                          | state     | `horizontal`                                                                             | On the toolbar: its axis (React Aria).                                                                     |
| `data-rating`                               | attribute | `up`, `down`                                                                             | On a rating toggle: which rating it chooses.                                                               |
| `data-placement`                            | state     | `top`, `bottom`, `left`, `right`                                                         | On the emoji popover: its resolved side (React Aria).                                                      |
| `data-entering`                             | state     | `true`                                                                                   | On the emoji popover: it is opening (React Aria).                                                          |
| `data-exiting`                              | state     | `true`                                                                                   | On the emoji popover: it is closing (React Aria).                                                          |
| `ui-chat-approval-picker`                   | root      |                                                                                          | The trigger (also `ui-button`); `data-compact` while the composer is compact.                              |
| `ui-chat-approval-picker__level`            | slot      |                                                                                          | The level in force's name on the trigger.                                                                  |
| `ui-chat-approval-picker__menu`             | slot      |                                                                                          | The menu of levels (also `ui-menu`).                                                                       |
| `ui-chat-model-picker`                      | root      |                                                                                          | The trigger (also `ui-button`).                                                                            |
| `ui-chat-model-picker__model`               | slot      |                                                                                          | The current model's name on the trigger.                                                                   |
| `ui-chat-model-picker__effort`              | slot      |                                                                                          | The current effort's name on the trigger, while the model takes one.                                       |
| `ui-chat-model-picker__menu`                | slot      |                                                                                          | The menu of models and efforts (also `ui-menu`).                                                           |
| `data-menu-style`                           | attribute | `sections`, `submenus`                                                                   | On the trigger and the menu: how the menu lays out its parts.                                              |
| `ui-chat-model-picker__submenu`             | slot      |                                                                                          | The Effort or More models submenu (also `ui-menu`).                                                        |
| `ui-chat-model-picker__chip`                | slot      |                                                                                          | A chip after a model's or an effort's name (also `ui-badge`).                                              |
| `ui-chat-model-picker__slider`              | slot      |                                                                                          | The effort slider (`role="group"`); `data-disabled` while it chooses nothing.                              |
| `ui-chat-model-picker__slider-header`       | slot      |                                                                                          | Its label and current effort.                                                                              |
| `ui-chat-model-picker__slider-label`        | slot      |                                                                                          | Its visible label.                                                                                         |
| `ui-chat-model-picker__slider-value`        | slot      |                                                                                          | The current effort's name.                                                                                 |
| `ui-chat-model-picker__slider-track`        | slot      |                                                                                          | The track.                                                                                                 |
| `ui-chat-model-picker__slider-fill`         | slot      |                                                                                          | The track up to the current step.                                                                          |
| `ui-chat-model-picker__slider-mark`         | slot      |                                                                                          | A step's mark.                                                                                             |
| `data-in-range`                             | state     | `true`                                                                                   | On a mark at or before the current step.                                                                   |
| `ui-chat-model-picker__slider-thumb`        | slot      |                                                                                          | The thumb.                                                                                                 |
| `ui-chat-model-picker__slider-info`         | slot      |                                                                                          | The effort info text below the track.                                                                      |
| `data-fill`                                 | attribute | `gradient`, `sparkles`                                                                   | On the slider: the chosen effort's fill look.                                                              |
| `data-animated`                             | state     | `true`                                                                                   | On the slider: the stylesheet may animate it.                                                              |
| `ui-chat-model-picker__slider-sparkle`      | slot      |                                                                                          | A sparkle in a `sparkles` fill.                                                                            |
| `data-has-effort`                           | state     | `true`                                                                                   | The current model takes an effort, which the trigger shows.                                                |
| `data-compact`                              | state     | `true`                                                                                   | The composer around it is compact: the trigger shows its icon alone.                                       |
| `ui-chat-parts`                             | root      |                                                                                          | The parts' `<div>`.                                                                                        |
| `ui-chat-parts__text`                       | slot      |                                                                                          | A text part: the Markdown root (also `ui-markdown`) or a plain-text `<div>`.                               |
| `ui-chat-parts__token`                      | slot      |                                                                                          | A token's pill: a mention's or command's label, or a reference's chip.                                     |
| `ui-chat-parts__math`                       | slot      |                                                                                          | A math span; publishes `data-display` (`inline`, `display`) and, while typeset, `data-status`.             |
| `ui-chat-parts__math-source`                | slot      |                                                                                          | The math's source as written, while it typesets or when it does not.                                       |
| `ui-chat-parts__diff`                       | slot      |                                                                                          | A diff part: its title and its `TextDiff`.                                                                 |
| `ui-chat-parts__diff-title`                 | slot      |                                                                                          | A diff part's title.                                                                                       |
| `data-format`                               | attribute | `markdown`, `plain`                                                                      | On a text part: how it renders.                                                                            |
| `data-kind`                                 | attribute | `mention`, `command`, `reference`, `trigger`                                             | On a token: what it stands for.                                                                            |
| `ui-chat-question`                          | root      |                                                                                          | The card (`role="group"`).                                                                                 |
| `ui-chat-question__form`                    | slot      |                                                                                          | The pending card's questionnaire (also `ui-questionnaire`).                                                |
| `ui-chat-question__tabs`                    | slot      |                                                                                          | The questions' tabs, the counter and the panel (also `ui-tabs`).                                           |
| `ui-chat-question__tab`                     | slot      |                                                                                          | One question's tab (also `ui-tabs__tab`).                                                                  |
| `ui-chat-question__progress`                | slot      |                                                                                          | The counter after the tabs.                                                                                |
| `ui-chat-question__panel`                   | slot      |                                                                                          | The shown question's panel (also `ui-tabs__panel`).                                                        |
| `ui-chat-question__item`                    | slot      |                                                                                          | One question (also `ui-questionnaire__item`).                                                              |
| `ui-chat-question__question`                | slot      |                                                                                          | The question's title.                                                                                      |
| `ui-chat-question__body`                    | slot      |                                                                                          | The blocks after the question's title (also `ui-questionnaire__description`).                              |
| `ui-chat-question__answer`                  | slot      |                                                                                          | The options, the Other field and the preview.                                                              |
| `ui-chat-question__options`                 | slot      |                                                                                          | The radio group or checkbox group.                                                                         |
| `ui-chat-question__option`                  | slot      |                                                                                          | One option: its radio or checkbox and description.                                                         |
| `ui-chat-question__recommended`             | slot      |                                                                                          | The "Recommended" badge (also `ui-badge`).                                                                 |
| `ui-chat-question__description`             | slot      |                                                                                          | An option's description.                                                                                   |
| `ui-chat-question__check`                   | slot      |                                                                                          | The check after a chosen single option or an answered choice (also `ui-icon`).                             |
| `ui-chat-question__other`                   | slot      |                                                                                          | The field for the words given for Other (also `ui-text-field`).                                            |
| `ui-chat-question__text`                    | slot      |                                                                                          | The field of a free-text question (also `ui-text-field`).                                                  |
| `ui-chat-question__preview`                 | slot      |                                                                                          | The preview of the focused or chosen option.                                                               |
| `ui-chat-question__error`                   | slot      |                                                                                          | Why the last request failed (also `ui-inline-error`).                                                      |
| `ui-chat-question__actions`                 | slot      |                                                                                          | Back, Next or Submit, and Dismiss.                                                                         |
| `ui-chat-question__back`                    | slot      |                                                                                          | The Back button (also `ui-button`).                                                                        |
| `ui-chat-question__next`                    | slot      |                                                                                          | The Next button (also `ui-button`).                                                                        |
| `ui-chat-question__submit`                  | slot      |                                                                                          | The Submit button (also `ui-button`).                                                                      |
| `ui-chat-question__dismiss`                 | slot      |                                                                                          | The Dismiss button (also `ui-button`).                                                                     |
| `ui-chat-question__announcement`            | slot      |                                                                                          | The visually hidden status that announces a pending card.                                                  |
| `ui-chat-question__summary`                 | slot      |                                                                                          | The answers of an answered card (`<dl>`).                                                                  |
| `ui-chat-question__summary-item`            | slot      |                                                                                          | One question and its answer.                                                                               |
| `ui-chat-question__summary-question`        | slot      |                                                                                          | The question's text (`<dt>`).                                                                              |
| `ui-chat-question__summary-answer`          | slot      |                                                                                          | What the reader answered (`<dd>`).                                                                         |
| `ui-chat-question__summary-choices`         | slot      |                                                                                          | The list of what the reader chose or wrote (`<ul>`).                                                       |
| `ui-chat-question__summary-choice`          | slot      |                                                                                          | One chosen option or the words given (`<li>`).                                                             |
| `ui-chat-question__summary-label`           | slot      |                                                                                          | A choice's label, or the words given.                                                                      |
| `ui-chat-question__summary-description`     | slot      |                                                                                          | A chosen option's description.                                                                             |
| `ui-chat-question__status`                  | slot      |                                                                                          | "Dismissed" on a dismissed card.                                                                           |
| `data-status`                               | attribute | `pending`, `answered`, `dismissed`                                                       | On the root: whether the card asks or sums up.                                                             |
| `data-stepped`                              | state     | `true`                                                                                   | On the root: more than one question, asked one at a time while pending.                                    |
| `data-submitting`                           | state     | `true`                                                                                   | On the root: the answers or the dismissal sent are unsettled.                                              |
| `data-answered-mark`                        | attribute | `icon`, `style`                                                                          | On the root: how answered tabs are marked.                                                                 |
| `data-selection-mode`                       | attribute | `single`, `multiple`, `none`                                                             | On the item: how the question is answered.                                                                 |
| `data-has-preview`                          | state     | `true`                                                                                   | On the answer: an option has a preview.                                                                    |
| `data-orientation`                          | attribute | `vertical`                                                                               | On the radio group: the arrow-key axis (React Aria).                                                       |
| `data-readonly`                             | state     | `true`                                                                                   | On the options: read-only while submitting or unanswerable (React Aria).                                   |
| `data-selected`                             | state     | `true`                                                                                   | On an option: chosen or ticked.                                                                            |
| `data-recommended`                          | state     | `true`                                                                                   | On an option: the agent recommends it.                                                                     |
| `data-other`                                | state     | `true`                                                                                   | On an option: the Other choice.                                                                            |
| `data-answered`                             | state     | `true`                                                                                   | On a tab: the question has an answer.                                                                      |
| `ui-chat-sources`                           | root      |                                                                                          | The sources' disclosure `<div>` (React Aria `Disclosure`).                                                 |
| `ui-chat-sources__trigger`                  | slot      |                                                                                          | The trigger button.                                                                                        |
| `ui-chat-sources__label`                    | slot      |                                                                                          | The label counting the sources, which also names the list.                                                 |
| `ui-chat-sources__indicator`                | slot      |                                                                                          | The disclosure chevron (also `ui-glyph`).                                                                  |
| `ui-chat-sources__panel`                    | slot      |                                                                                          | The panel holding the list (React Aria `DisclosurePanel`).                                                 |
| `ui-chat-sources__list`                     | slot      |                                                                                          | The `<ol>` of sources.                                                                                     |
| `ui-chat-sources__item`                     | slot      |                                                                                          | One source's `<li>`.                                                                                       |
| `ui-chat-sources__title`                    | slot      |                                                                                          | A source's title: a link (also `ui-link`) or text.                                                         |
| `ui-chat-sources__site`                     | slot      |                                                                                          | A source's site.                                                                                           |
| `ui-chat-sources__snippet`                  | slot      |                                                                                          | A source's snippet.                                                                                        |
| `ui-chat-citation`                          | root      |                                                                                          | The marker's trigger: a link (also `ui-link`) or a bare button.                                            |
| `ui-chat-citation__marker`                  | slot      |                                                                                          | The visible `[n]`, hidden from assistive technology.                                                       |
| `ui-chat-citation__card`                    | slot      |                                                                                          | The preview card (also `ui-hover-card`), portalled.                                                        |
| `ui-chat-citation__title`                   | slot      |                                                                                          | The card's title: a link (also `ui-link`) or text.                                                         |
| `ui-chat-citation__site`                    | slot      |                                                                                          | The card's site.                                                                                           |
| `ui-chat-citation__snippet`                 | slot      |                                                                                          | The card's snippet.                                                                                        |
| `data-expanded`                             | state     | `true`                                                                                   | On the sources' root: the list shows (React Aria).                                                         |
| `data-focus-visible-within`                 | state     | `true`                                                                                   | On the sources' root or panel: keyboard focus inside (React Aria).                                         |
| `data-hovered`                              | state     | `true`                                                                                   | On the trigger, while the pointer is over it (React Aria).                                                 |
| `data-pressed`                              | state     | `true`                                                                                   | On the trigger, while pressed (React Aria).                                                                |
| `data-focused`                              | state     | `true`                                                                                   | On the trigger, while focused (React Aria).                                                                |
| `data-focus-visible`                        | state     | `true`                                                                                   | On the trigger, while focused by keyboard (React Aria).                                                    |
| `ui-chat-tool-call`                         | root      |                                                                                          | The card's `<div>`.                                                                                        |
| `ui-chat-tool-call__disclosure`             | slot      |                                                                                          | The collapsible header and body (also `ui-disclosure`).                                                    |
| `ui-chat-tool-call__heading`                | slot      |                                                                                          | The heading around the trigger (also `ui-disclosure__heading`).                                            |
| `ui-chat-tool-call__status-glyph`           | slot      |                                                                                          | The status glyph in the trigger (also `ui-glyph`, or `ui-spinner` while running).                          |
| `ui-chat-tool-call__summary`                | slot      |                                                                                          | The label, status, duration and badge, which wrap beside the glyph.                                        |
| `ui-chat-tool-call__label`                  | slot      |                                                                                          | The label in the trigger.                                                                                  |
| `ui-chat-tool-call__target`                 | slot      |                                                                                          | What the call acted on, after the label.                                                                   |
| `ui-chat-tool-call__status`                 | slot      |                                                                                          | The status text in the trigger.                                                                            |
| `ui-chat-tool-call__duration`               | slot      |                                                                                          | The duration in the trigger.                                                                               |
| `ui-chat-tool-call__badge`                  | slot      |                                                                                          | The auto-approved badge (also `ui-badge`).                                                                 |
| `ui-chat-tool-call__body`                   | slot      |                                                                                          | The collapsible body (also `ui-disclosure__panel`).                                                        |
| `ui-chat-tool-call__part`                   | slot      |                                                                                          | The arguments or the result.                                                                               |
| `ui-chat-tool-call__part-header`            | slot      |                                                                                          | A part's title and copy button.                                                                            |
| `ui-chat-tool-call__part-title`             | slot      |                                                                                          | A part's title.                                                                                            |
| `ui-chat-tool-call__copy`                   | slot      |                                                                                          | A part's copy button (also `ui-copy-button`).                                                              |
| `ui-chat-tool-call__json`                   | slot      |                                                                                          | A part's scrolling JSON text (also `ui-scroll-region`).                                                    |
| `ui-chat-tool-call__empty`                  | slot      |                                                                                          | The note of a body with nothing to show.                                                                   |
| `ui-chat-tool-call__error`                  | slot      |                                                                                          | A failed call's error, at the top of the body.                                                             |
| `ui-chat-tool-call__approval`               | slot      |                                                                                          | The approval request, then its decision.                                                                   |
| `ui-chat-tool-call__prompt`                 | slot      |                                                                                          | The pending request's question.                                                                            |
| `ui-chat-tool-call__actions`                | slot      |                                                                                          | The row of approval buttons.                                                                               |
| `ui-chat-tool-call__action`                 | slot      |                                                                                          | An approval button (also `ui-button`).                                                                     |
| `ui-chat-tool-call__deny-form`              | slot      |                                                                                          | The deny reason form (also `ui-form`).                                                                     |
| `ui-chat-tool-call__reason`                 | slot      |                                                                                          | The deny reason field (also `ui-text-field`).                                                              |
| `ui-chat-tool-call__decision`               | slot      |                                                                                          | The decision status.                                                                                       |
| `data-variant`                              | attribute | `card`, `row`                                                                            | On the card: a card on its own, or a quiet row among a reply's steps.                                      |
| `data-status`                               | state     | `pending`, `running`, `approval-requested`, `succeeded`, `failed`, `denied`, `cancelled` | On the card: where the call stands.                                                                        |
| `data-kind`                                 | state     | `read`, `edit`, `command`, `search`, `fetch`, `other`                                    | On the card: what the call does.                                                                           |
| `data-animated`                             | attribute | `true`                                                                                   | On a running call's status glyph while it is animated.                                                     |
| `data-auto-approved`                        | state     | `true`                                                                                   | On the card: the call ran without asking because it was always allowed.                                    |
| `data-letter`                               | attribute | one letter or digit                                                                      | On a letter status glyph: the letter it shows.                                                             |
| `data-part`                                 | state     | `arguments`, `result`                                                                    | On a part: which value it shows.                                                                           |
| `data-action`                               | state     | `approve`, `deny`, `always`                                                              | On an approval button: what it does.                                                                       |
| `data-decision`                             | state     | `approved`, `denied`, `always`                                                           | On the approval: the reader's decision, once made.                                                         |
