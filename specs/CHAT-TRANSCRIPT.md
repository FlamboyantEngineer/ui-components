# Chat Transcript

`ChatTranscript` is a conversation: messages from people, an assistant or the system, oldest first, in a `feed` that is one tab stop. It follows the latest message as messages arrive and stream in (or, in anchor mode, keeps the reader's sent message at the top while the reply fills in below), stops when the reader scrolls away, offers a "jump to latest" control that counts what arrived meanwhile, announces new messages through its own live region, loads older history at the top while keeping the reader's place, jumps to a highlighted message, marks the unread and reports what the reader has seen, and can virtualize a very long history. `ChatMessage` is one message: the author's avatar and name, a [Relative Time](RELATIVE-TIME.md), the content, its actions and its status. A [Message Composer](MESSAGE-COMPOSER.md) usually sits below it.

Around the messages sit the conversation parts: `ChatQuote` (a quoted reply), `ChatDateSeparator`, `ChatUnreadDivider`, `ChatTypingIndicator` and `ChatReadReceipts`. `groupChatMessages` turns a host's messages into the sequence to render: date separators, the unread divider and each message with its group position.

## UIC-CHAT-TRANSCRIPT-1 - Transcript

### UIC-CHAT-TRANSCRIPT-1.1 - Feed

`ChatTranscript` shall render a `ui-chat-transcript` root holding a [Scroll Region](SCROLL-REGION.md) (`ui-chat-transcript__log`) whose viewport holds a `feed` (`ui-chat-transcript__feed`) named by `aria-label`, `aria-labelledby` or else the provider string `conversation` (its other labelling props pass to it too), holding the children: `ChatMessage` articles and the parts between them, such as separators, which carry no role of their own (a status, such as a typing indicator, sits outside the transcript). The feed is not a live region; new messages are announced separately (UIC-CHAT-TRANSCRIPT-3.6). While there are no children the root publishes `data-empty` and there is no feed: `emptyState` shows in the viewport in `ui-chat-transcript__empty`, such as suggested first questions.

Implementation: `src/components/chat-transcript/chat-transcript.tsx`, `src/components/chat-transcript/transcript-parts.tsx`, `src/core/strings/content.ts`
Verification: `src/components/chat-transcript/chat-transcript.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-1.2 - Following the latest message

With `scrollMode="follow"` (the default) the transcript shall start at its latest message and keep the bottom in view as messages arrive or grow while the reader is there: after a render that changes the children's keys, the virtualized window or the settings that drive scrolling (`scrollMode`, `highlightedMessageId`, `hasOlder`, `isLoadingOlder`, `firstUnreadId`, `isTranscriptInert`), and whenever the content or the viewport resizes. A render that changes none of these, such as a token streaming into a reply, reads no layout and writes no scroll position: the reply's growth resizes the content, and that keeps the bottom in view once. Each such pass reads the children's keys once, publishes the messages' positions and tab stop only then, and settles the scroll position once. Scrolling up stops the following, so the reader keeps their place while a reply streams; scrolling back to the bottom, or sending a message of their own (a `sent` message arriving), follows again. Only the reader's own scrolling stops it: a viewport that shrinks or grows as the composer below it does (a draft wrapping onto more lines, or shrinking again), and a scroll position the browser clamps as the scroll range shrinks, keep the following, and so does a scroll event that finds the view where the transcript last left it (within half a pixel, which is rounding): that is the transcript's own scroll heard late, after the content may have grown again, so it settles the following again rather than reading a stop from a view no longer at the bottom. A wheel down at the end, which the browser may answer by moving the view up a pixel to its own fractional end, keeps the following too, even when the transcript's own scroll is heard late between the wheel and that pixel. A view a whole pixel away is otherwise the reader's scroll and is kept, so a slow scroll of one pixel an event, as a precision touchpad or a dragged scrollbar makes, moves the view. So does a scroll event that finds the view higher after the viewport changed height: the browser clamped the position while the viewport grew for a moment (the composer shrinking) and the composer grew again before the event arrived. A reader who scrolls up while a reply streams still stops it, since content growing never counts. Typing therefore never stops it, and typing while scrolled away keeps the reader's place. The transcript keeps the scroll position itself, so the reference stylesheet turns the browser's own scroll anchoring off in the viewport (`overflow-anchor: none`).

Implementation: `src/components/chat-transcript/transcript-scroll.ts`, `src/components/chat-transcript/use-transcript.ts`, `src/components/chat-transcript/transcript-commit.ts`, `labs/reference/chat-transcript.css`
Verification: `src/components/chat-transcript/chat-transcript.test.tsx`, `src/components/chat-transcript/transcript-anchor.test.tsx`, `src/components/chat-transcript/transcript-commit-pass.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-1.3 - Jump to latest

While the reader is scrolled away from the bottom, a button (`ui-chat-transcript__jump`, a `Button` with the `arrow-down` glyph) shall show after the log: an icon-only button named by the provider string `jumpToLatest`, or, while new messages arrived out of view, the glyph followed by their count (UIC-CHAT-TRANSCRIPT-4.4). The bundled stylesheets layer it over the messages with a solid fill. Pressing it scrolls to the latest message, which follows again, moves focus to the latest message and hides the button. Scrolling back to the bottom hides it too. The bottom counts within two pixels, here and for the following (UIC-CHAT-TRANSCRIPT-1.2): browsers round the scroll range to whole pixels while heights and the scroll position stay fractional, so the furthest a reader can scroll may stop a pixel or more short of it, and must still hide the button.

Implementation: `src/components/chat-transcript/chat-transcript.tsx`, `src/components/chat-transcript/use-transcript.ts`, `src/core/strings/content.ts`, `labs/reference/chat-transcript.css`, `labs/shadcn/chat-transcript.css`
Verification: `src/components/chat-transcript/chat-transcript.test.tsx`, `e2e/chat-transcript.spec.ts`, `e2e/chat-dock-panel.spec.ts`

### UIC-CHAT-TRANSCRIPT-1.4 - Hooks and caller attributes

`ChatTranscript` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes and `id` to its root; its labelling props name the feed.

Implementation: `src/components/chat-transcript/chat-transcript.tsx`, `src/components/chat-transcript/transcript-hooks.ts`
Verification: `src/components/chat-transcript/chat-transcript.test.tsx`

### UIC-CHAT-TRANSCRIPT-1.5 - Anchoring the reader's message

With `scrollMode="anchor"`, when a `sent` message arrives the transcript shall bring it to the top of the view (the top of the viewport's content box) with a glide: the scroll position speeds up evenly for the first six thirteenths of the time, travels at full speed, then slows evenly to a stop on the message, never past it, over 292.5 ms plus 0.2925 ms per pixel of travel, at most 520 ms. A reader who asks for reduced motion gets the end at once. The reader's own wheel, touch or pointer press on the viewport stops the glide where it is, and the reader's place then holds; wheeling down while the view is at its end follows the latest message again, though nothing is left to scroll. Content that changes height above the message, such as older messages loading, moves the glide along with it, so the message only ever comes closer to the top. While it glides, the view counts as on its way to the latest message: no Jump to latest control and no count of what arrived. The message then stays at the top while the reply fills in below it. To keep that scroll range, a spacer (`ui-chat-transcript__spacer`, after the feed) takes the height the content below the anchored message lacks, shrinking as the reply grows, with its height set inline. Once the reply fills that space, the view follows it to its end as it streams, as `follow` does. `isReplying` says that a reply is running: a `sent` message that arrives while the last commit had a reply running and steers, either marked `isSteer` (sent into the reply, which runs on after it, [UIC-CHAT-12.9](CHAT.md#uic-chat-129---steering-without-stopping)) or with its previous reply `cancelled` (a reply stopped for it), leaves the hold as it was and glides nowhere; a message sent while the transcript is idle, or one that goes out once the reply finished (a queued message), glides. Scrolling away stops the anchoring as it stops the following, and the spacer shrinks to what the view still shows of it, never growing back, so the view does not jump and scrolling down then stops where the conversation ends instead of in the space kept for the reply; reaching the end then follows, and so does Jump to latest. Switching to `follow` drops the anchor and the spacer. When the last sent message leaves and another `sent` message stands in its place with no fewer messages after it, as when the server's id replaces a temporary one, it is the same message under a new id: the view stays held, or where the reader left it, and nothing glides. When that message is the only one, no message survives the change, so only a transcript with a `conversationId`, which stays the same, knows it again and treats what came with it as arrivals; without one the conversation starts over ([UIC-CHAT-TRANSCRIPT-3.7](#uic-chat-transcript-37---messages-register-with-the-transcript)), since another conversation can start with a sent message too. Removing the anchored message from the history releases its reserved space immediately. Scrolling the row outside the virtual window leaves it anchored while its key belongs to this history.

Implementation: `src/components/chat-transcript/transcript-scroll.ts`, `src/components/chat-transcript/transcript-motion.ts`, `src/components/chat-transcript/transcript-commit.ts`, `src/components/chat-transcript/chat-transcript.tsx`, `src/components/chat-transcript/use-transcript.ts`
Verification: `src/components/chat-transcript/transcript-anchor.test.tsx`, `src/components/chat-transcript/transcript-motion.test.ts`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-1.6 - Virtualized history

With `isLoadingInitial`, the transcript holds back rows and older-history requests while the host fetches the opening history. Clear the flag together with the initial rows. The settled history opens at the same position and with the same bounded mounts as a populated transcript on first render, without announcing arrivals. Subsequent appends are live. Without the flag, the first messages added to an empty transcript are also live.

The transcript reuses message positions while the order and classification of its children stay the same. A grouped Chat history supplies keyed items directly and creates React elements only for mounted rows.

While the reader selects text over messages, every message from the selection's first to its last shall stay mounted wherever the view is, so Copy takes all of them: at most 500 messages, counted from where the selection began. They are released once the selection is gone or leaves the transcript.

Virtual window edges shall retain a half-viewport band beyond their normal overscan before dropping measured rows. Fractional size changes at an edge shall not repeatedly mount and unmount the same row; moving away shall still release it and keep the window bounded.

For the same set of ordered keys, finding the window and sizing its spacers shall take logarithmic or fewer lookups in the history length. Measuring or resizing a mounted row shall update the estimates without rereading the full key list.

Virtual window positions, measured row heights, and read position checks shall all use the viewport's layout pixels, including when an ancestor scales the transcript. Scaling the panel shall keep the scroll range and the ability to reach the start of the history.

With `virtualized`, the root shall publish `data-virtualized` and mount only the children within one view height above and below the visible area (the viewport's height, or the window's when the viewport is taller), plus the focused message, the anchored one, the one about to be focused (with a separator right before it, which comes into view with it), the highlighted one, the newest two children and received arrivals still streaming. Other arrivals stay mounted through their first registration and measurement commit, then release unless the window or another required exception retains them. A received streaming arrival stays mounted until its terminal status is registered, its final presentation is measured and any completion announcement is queued, then follows the same window and required exceptions. Each run of unmounted children is replaced by a spacer as tall as their measured heights (the average measured height until measured, with the feed's row gap between them), rounded to a whole pixel, so when a spacer above the view changes, the scroll position (which browsers keep in whole pixels) can keep the reader's place exactly. The measurements restart with each conversation ([UIC-CHAT-TRANSCRIPT-3.7](#uic-chat-transcript-37---messages-register-with-the-transcript)), so a new conversation's spacers average only its own messages. A transcript that turns `virtualized` while it shows its messages keeps them all through one commit, which measures them, so its spacers start from their true heights and the reader's place does not move. Following, anchoring, keeping the reader's place as history loads, the keyboard model, unread counts and announcements work as without it: moving focus to an unmounted message mounts it first, then brings it into view and focuses it.

Implementation: `src/components/chat-transcript/transcript-selection.ts`, `src/components/chat-transcript/transcript-window.ts`, `src/components/chat-transcript/transcript-heights.ts`, `src/components/chat-transcript/transcript-parts.tsx`, `src/components/chat-transcript/use-transcript.ts`, `src/components/chat-transcript/chat-transcript.tsx`, `src/components/chat-transcript/transcript-runtime.ts`, `src/components/chat-transcript/transcript-keys.ts`
Verification: `src/components/chat-transcript/transcript-virtual.test.tsx`, `src/components/chat-transcript/transcript-announcer.test.tsx`, `src/components/chat-transcript/transcript-conversation-reset.test.tsx`, `e2e/chat-transcript.spec.ts`, `src/components/chat-transcript/transcript-window.test.tsx`, `src/components/chat-transcript/transcript-heights.test.ts`

### UIC-CHAT-TRANSCRIPT-1.7 - Presentation

`presentation` shall publish `data-presentation` on the root: `embedded` (the default), where the reference stylesheet draws no border, corners or background, so the messages render directly on the surrounding surface (a page, panel or tab), and gives a received bubble a faint wash of the text color over that surface, so it stays distinct on a canvas and on a panel alike; or `framed`, where the transcript draws its own canvas inside a border with rounded corners. Only the frame changes: the log keeps its padding and its scrolling, and following, anchoring, the keyboard model, history, unread, jump controls and announcements work alike in both.

Implementation: `src/components/chat-transcript/chat-transcript.tsx`, `labs/reference/chat-transcript.css`
Verification: `src/components/chat-transcript/chat-transcript.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-1.8 - Transcript overlay

`transcriptOverlay` shall render nonempty content in `ui-chat-transcript__overlay` over the log, outside the viewport, feed and keyboard model. The host supplies controls and marks status text with `role="status"` or a [Loading Card](LOADING-OVERLAY.md). By default the log stays interactive. The reference sheet positions the overlay within the transcript and lets pointer input outside its content through.

With `isTranscriptInert`, independently of the overlay, the root shall publish `data-inert`. The log viewport, including any empty state, becomes inert and the feed releases its tab stop. Its transient overlays follow the same loading boundary as [Loading Region](LOADING-OVERLAY.md). Both jump controls disappear, handing focus to the transcript root if needed. Focus inside the log waits on the transcript root and returns when possible unless the reader moved elsewhere. Overlay controls stay available. If several nested regions still block the original focus target when the log reopens, focus moves to the [outermost remaining blocker](LOADING-OVERLAY.md#uic-loading-overlay-34---nested-regions). The transcript keeps its scroll position, virtualization, streaming and unread counts. It pauses read receipts, including unsettled ones, and groups message announcements until interaction resumes. A suspended loading boundary around the transcript also pauses receipts. An overlay that leaves the log interactive lets the read delay continue. Changing `conversationId` or unmounting drops the old overlay, focus target, pending reads and announcements.

Implementation: `src/components/chat-transcript/chat-transcript.tsx`, `src/components/chat-transcript/transcript-parts.tsx`, `src/components/chat-transcript/transcript-hooks.ts`, `src/components/chat-transcript/transcript-runtime.ts`, `src/components/chat-transcript/use-transcript.ts`, `src/components/chat-transcript/transcript-sync.ts`, `src/components/chat-transcript/transcript-announcer.tsx`, `src/utils/use-blocked-focus.ts`, `labs/reference/chat-transcript.css`
Verification: `src/components/chat-transcript/transcript-overlay.test.tsx`, `e2e/chat-transcript.spec.ts`

## UIC-CHAT-TRANSCRIPT-2 - Message

### UIC-CHAT-TRANSCRIPT-2.1 - Parts

`ChatMessage` shall render through the [Message](MESSAGE.md) and [Bubble](BUBBLE.md) parts: a `Message` `<article>` (`ui-chat-message`, aligned to the `end` for a `sent` message and the `start` otherwise) with, given an `author`, a decorative small `Avatar` (`ui-chat-message__avatar`) in a `MessageAvatar`, and a `MessageContent` (`ui-chat-message__body`) holding the author's name (`ui-chat-message__author`, or the provider's `unnamed` string for a blank name) and, given a `time`, a `RelativeTime` (`ui-chat-message__time`, read against `getNow`), both in a `MessageHeader` (`ui-chat-message__header`); then the children in a `Bubble` (`ui-chat-message__content`) holding a `BubbleContent` and, after it, `actions` in `ui-chat-message__actions`, so a stylesheet anchors them to the bubble the reader sees, and the footer in a `MessageFooter` (`ui-chat-message__footer`). The transcript announces the text of the `BubbleContent` alone. The bubble takes the message's side and its surface from the message: `secondary` for a `sent` message, `muted` for a `received` one and `ghost` for a `plain` message or a `system` notice. Without an author or a time there is no header.

Implementation: `src/components/chat-transcript/chat-message.tsx`
Verification: `src/components/chat-transcript/chat-transcript.test.tsx`

### UIC-CHAT-TRANSCRIPT-2.2 - Origin and status

`ChatMessage` shall publish `origin` as `data-origin`: `sent` by the reader, `received` from someone else (the default), or a `system` notice, and `status` as `data-status`: `complete` (the default), `streaming`, `error`, or `cancelled` when the reader stopped it. A streaming message is busy (`aria-busy="true"`) by default. While `isAwaitingResponse`, it exposes its interactive content with `data-status="complete"` and no busy attribute. It continues to track the same stream until its actual terminal status arrives. A cancelled message keeps its partial content and shows the provider string `chatStopped` (`Stopped`) in `ui-chat-message__stopped`, inside `ui-chat-message__footer` after the content.

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-parts.tsx`, `src/core/strings/chat-message.ts`, `src/components/chat-transcript/chat-message-identity.ts`
Verification: `src/components/chat-transcript/chat-transcript.test.tsx`, `src/components/chat-transcript/chat-message.test.tsx`, `e2e/chat-transcript.spec.ts`, `src/components/chat-transcript/transcript-announcer.test.tsx`

### UIC-CHAT-TRANSCRIPT-2.3 - Hooks and caller attributes

`ChatMessage` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes and `id` to its root. A `ChatMessage` without an explicit caller DOM `id` generates its own stable DOM id. This generated id never replaces its transcript child-key identity. Within a transcript, `data-message-id` publishes the logical identity used by read, quote, focus and scroll operations; an explicit caller `id` still names the DOM element and supplies its explicit transcript alias.

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-identity.ts`
Verification: `src/components/chat-transcript/chat-transcript.test.tsx`, `src/components/chat/chat-instance-identity.test.tsx`

### UIC-CHAT-TRANSCRIPT-2.4 - Name and id

`ChatMessage` shall be named, through `aria-labelledby`, by a `hidden` element holding the provider string `chatMessageLabel` of the author's display name and the time's absolute date and time (the absolute text the time's tooltip shows, [UIC-RELATIVE-TIME-1.3](RELATIVE-TIME.md#uic-relative-time-13---absolute-date)), so the name keeps the author and the time while the header hides them; with neither the article has no name. The `id` is the article's DOM id, by which a transcript finds the message. The absolute date and time reads in the reader's time zone from the provider (`useTimeZone`), so a server render and its hydration name the message alike.

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-parts.tsx`, `src/core/strings/chat-message.ts`, `src/core/clock.ts`
Verification: `src/components/chat-transcript/chat-message.test.tsx`, `e2e/chat-transcript.spec.ts`, `src/components/chat-transcript/chat-message-server.test.tsx`

### UIC-CHAT-TRANSCRIPT-2.5 - Author presence

An `author` with a presence `status` shall draw the small [Avatar](AVATAR.md) in `ui-chat-message__avatar` with that `status` and `statusLabel`, named by the author and the status label (`Maria Santos, Away`), instead of a decorative one.

Implementation: `src/components/chat-transcript/chat-message-parts.tsx`
Verification: `src/components/chat-transcript/chat-message.test.tsx`

### UIC-CHAT-TRANSCRIPT-2.6 - Grouped messages

`ChatMessage` shall publish `groupPosition` as `data-group-position`: `single` (the default), `first`, `middle` or `last` in a run of messages by one author ([UIC-CHAT-TRANSCRIPT-6.2](#uic-chat-transcript-62---groups)). A `middle` or `last` message has no avatar and no author's name; its header holds only the time, which a stylesheet shows while the message is hovered or holds focus (UIC-CHAT-TRANSCRIPT-2.7), and its name still gives the author and the time (UIC-CHAT-TRANSCRIPT-2.4).

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-parts.tsx`, `labs/reference/chat-transcript.css`
Verification: `src/components/chat-transcript/chat-message.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-2.7 - Hover and focus

`ChatMessage` shall publish `data-hovered` while a pointer rests on it and `data-focus-within` while it or an element inside it has focus, so a stylesheet can show the actions bar and a grouped message's time on hover and on keyboard focus alike. The reference stylesheet floats the actions bar, with the smallest icon buttons and no border, shadow or box of its own, just above the bubble's top corner, the start for a `sent` message and the end otherwise, reaching only into the bubble's padding so it covers none of the text, however much wider than the bubble the message's row is, as for a long sent message that reaches the bubble's widest. Focus in an overlay a part opened elsewhere in the page, such as an actions menu, does not count; the part keeps its own trigger shown while its overlay is open.

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-parts.tsx`, `labs/reference/chat-transcript.css`
Verification: `src/components/chat-transcript/chat-message.test.tsx`, `e2e/chat-transcript.spec.ts`, `e2e/chat-transcript-actions.spec.ts`

### UIC-CHAT-TRANSCRIPT-2.8 - Delivery

`deliveryPresentation?: 'label' | 'fade'` shall default to label and publish `data-delivery-presentation`. For a sent message with delivery sending, fade keeps the Sending label visually hidden and the reference stylesheet dims the content. Once delivery settles, the normal content opacity and delivery/error controls remain. Full Chat forwards the same option to its messages.

A message with `delivery` shall publish it as `data-delivery` (`sending`, `sent`, `delivered`, `read` or `failed`) and show, in its footer, `ui-chat-message__delivery` holding a decorative glyph (`ui-chat-message__delivery-icon`: `clock`, `check`, `success`, `eye` or `error`) and the provider string `chatDelivery` (`Sending`, `Sent`, `Delivered`, `Read`, `Not sent`) in `ui-chat-message__delivery-label`, so the status never depends on color or shape alone. A `failed` message with `onRetry` and no `error` adds a Retry `Button` (`ui-chat-message__retry`, named by the provider string `retry`) to the footer, which calls `onRetry`. When Retry leaves while it holds focus (the host sends again or clears the error), focus moves to the message's article, which a message outside a transcript makes focusable for it (`tabindex="-1"`).

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-parts.tsx`, `src/core/strings/chat-message.ts`
Verification: `src/components/chat-transcript/chat-message.test.tsx`, `e2e/chat-transcript.spec.ts`, `e2e/chat-native.spec.ts`

### UIC-CHAT-TRANSCRIPT-2.9 - Error

A message with `error` shall show `ui-chat-message__error` after the footer, holding the text and, with `onRetry`, the Retry button (UIC-CHAT-TRANSCRIPT-2.8), which then leaves the footer. Outside a transcript the text is a `role="alert"` element. Inside a transcript it has no role: the transcript announces the failure once ([UIC-CHAT-TRANSCRIPT-3.6](#uic-chat-transcript-36---announcing-new-messages)), where an alert in the message would be read again each time a virtualized transcript mounts it, and never for a reply that fails out of view.

Implementation: `src/components/chat-transcript/chat-message-parts.tsx`, `src/components/chat-transcript/transcript-context.ts`
Verification: `src/components/chat-transcript/chat-message.test.tsx`, `src/components/chat-transcript/transcript-announcer.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-2.10 - Edited and deleted

`isEdited` shall show the provider string `edited` in `ui-chat-message__edited` in the footer. `isDeleted` shall publish `data-deleted` and replace the content with the provider string `chatMessageDeleted` (`Message deleted`) in `ui-chat-message__content`, leaving out the quote, the footer's markers, the error, the reactions and the actions; the avatar, the header, a time placed in the footer and the readers stay.

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-parts.tsx`, `src/core/strings/chat-message.ts`
Verification: `src/components/chat-transcript/chat-message.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-2.11 - Quote

A message with `quote` (`ChatQuoteData`: `authorName`, `excerpt`, `messageId`) shall show a `ChatQuote` ([UIC-CHAT-TRANSCRIPT-5.1](#uic-chat-transcript-51---quote)) in `ui-chat-message__quote` before the content. With a `messageId` and `onQuotePress`, the quote is a button that calls `onQuotePress(messageId)`, so the host can jump to the quoted message.

Implementation: `src/components/chat-transcript/chat-message-parts.tsx`
Verification: `src/components/chat-transcript/chat-message.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-2.12 - Reactions and readers

`reactions` (usually a [Reaction Bar](REACTION-BAR.md)) shall render in `ui-chat-message__reactions` after the error, and `readers` (usually `ChatReadReceipts`, [UIC-CHAT-TRANSCRIPT-5.5](#uic-chat-transcript-55---read-receipts)) in `ui-chat-message__readers`, last in the body. Each slot renders only with content. The reference stylesheet sets the reactions at the bottom end of every message, sent or received, under the content and the footer and clear of the actions, wrapping onto more lines when the message is narrow; right under the content, a summary reaction bar ([UIC-REACTION-BAR-1.7](REACTION-BAR.md#uic-reaction-bar-17---summary)) overlaps the bubble's bottom edge at its end, and under a footer or an error it keeps clear of them; the readers sit at the end of sent messages only.

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-parts.tsx`
Verification: `src/components/chat-transcript/chat-message.test.tsx`, `e2e/chat-transcript.spec.ts`, `e2e/chat-chat-message-actions.spec.ts`

### UIC-CHAT-TRANSCRIPT-2.13 - Avatar, name, time and background

`showAvatar={false}` shall leave out the avatar and publish `data-avatar-hidden`, so a stylesheet lines grouped messages up without the avatar's space; `showAuthorName={false}` shall leave out the author's name, the header keeping the time; both default to `true`. `timePlacement` shall place the time: in the header (`header`, the default); in `ui-chat-message__footer`, before the markers, under the content (`footer`), also for a grouped or deleted message, so a stylesheet shows it with the actions while the message is hovered or holds focus (UIC-CHAT-TRANSCRIPT-2.7), as the reference stylesheet does; in a tooltip (`tooltip`, an `AnchoredTooltip` over `ui-chat-message__body` holding the relative time in `ui-chat-message__time`), shown once the message has been hovered or held focus for the tooltip delay (`TOOLTIP_DELAY`) and hidden from assistive technology, since the message's name already holds the time, and created at the message's first hover or focus, so a long conversation does not carry a tooltip's positioning and listeners for every message; or nowhere (`none`), also not in a grouped message. A footer that holds only the time shall publish `data-time-only`. `collapseFooterTime` (default `false`) shall publish `data-collapse-footer-time` on the message, so a stylesheet gives such a footer no room until it shows: the reference stylesheet then opens its line after a short pause on hover or focus and slides it open, so a pointer passing over the chat moves nothing, and takes back the body's gap above it while closed. Without it the reference stylesheet keeps the time's line. `streamingCaret` (default `false`) shall publish `data-streaming-caret` on a `received` message whose `status` is `streaming` and that is not deleted, and on no other, so a stylesheet draws a caret after the content while text streams in; the reference stylesheet draws `▍` only then, never for `status` alone. The message stays busy (`aria-busy`) with or without it. With neither a name nor a time in the header there is no header. The message's name keeps the author and the time either way (UIC-CHAT-TRANSCRIPT-2.4). `ChatMessage` shall publish `variant` as `data-variant`: `bubble` (the default), whose content the reference stylesheet draws on a background, or `plain`, whose content it draws as text on the page without a background, a plain `received` message filling its width (`width`, below) and its body filling the row past the avatar, so its text, reasoning, steps and tool calls start at one edge and opening them changes no width. `ChatMessage` shall publish `width` as `data-width`: `inset`, which the reference stylesheet lets grow to 85% of the transcript, keeping a margin on the side away from the author, or `full`, which it lets take the whole width; a full-width bubble still fits its content. It defaults to `full` for a `plain` `received` message and to `inset` otherwise, so a plain reply set to `inset` keeps the margin too.

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-parts.tsx`, `labs/reference/chat-transcript.css`
Verification: `src/components/chat-transcript/chat-message.test.tsx`, `e2e/chat-display.spec.ts`

### UIC-CHAT-TRANSCRIPT-2.14 - Wide content

The reference stylesheet shall keep every message within the transcript's width, whatever its content: `ui-chat-message__body` lays its parts out in one column no wider than the message, so prose, long words, links and inline code wrap within it, a code block scrolls sideways inside its own frame (or wraps, for a plain-text block, [UIC-CODE-BLOCK-4.1](CODE-BLOCK.md#uic-code-block-41---code-block-override)), and a wide table scrolls sideways inside its own frame ([UIC-MARKDOWN-2.5](MARKDOWN.md#uic-markdown-25---tables)). No content widens a bubble or the feed, or clips at the transcript's edge.

Implementation: `labs/reference/chat-transcript.css`
Verification: `e2e/chat-display.spec.ts`

### UIC-CHAT-TRANSCRIPT-2.15 - Skipping unchanged messages

`ChatMessage` shall skip rendering unchanged content when a parent renders again with shallowly equal props, so a host that passes the same `author`, `quote`, callbacks and content for a message draws it once: a token streamed into one message draws that message alone. Its place in the transcript, the highlight and the count in `aria-setsize` ([UIC-CHAT-TRANSCRIPT-3.7](#uic-chat-transcript-37---messages-register-with-the-transcript)) change on its `<article>` without drawing its content again. An `author` or `quote` object changed in place shows no change; pass a new object.

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-identity.ts`
Verification: `src/components/chat-transcript/chat-message-renders.test.tsx`

### UIC-CHAT-TRANSCRIPT-2.16 - Spoken and quiet messages

`isSpoken` marks a message said in a voice session: the root publishes `data-spoken`, which the reference stylesheet draws as italic content with no visible label, and the footer holds the provider string `chatSpoken` ("Spoken") for assistive technology only, visually hidden, before the edited marker. The footer counts as time-only when nothing else shows in it. `isQuiet` says that the reader said or heard the message already: in a transcript its arrival neither brings the view to it (in `anchor` or `follow` mode, nor clears the count of what arrived) nor is announced, also once it completes; its error is still announced.

Implementation: `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-message-parts.tsx`, `src/components/chat-transcript/transcript-commit.ts`, `src/components/chat-transcript/transcript-registry.ts`
Verification: `src/components/chat-transcript/chat-message-spoken.test.tsx`

## UIC-CHAT-TRANSCRIPT-3 - Navigation and announcements

### UIC-CHAT-TRANSCRIPT-3.1 - One tab stop

The feed shall be one tab stop with a roving `tabindex`: the newest message has `tabindex="0"` and every other message `-1`, until the reader focuses a message, which then holds the tab stop while focus stays in the feed; once focus leaves the feed the newest message is the entry point again. When the message that holds focus, or one that opened the overlay holding it, is removed and focus is lost with it, focus moves to the message now in its place, else to the one before it, else to the transcript's root. Controls inside messages (links, buttons, fields) are out of the tab order (`tabindex="-1"`, their own value restored when the reader enters the message, and reapplied to controls that render or change later), so Tab passes from the feed to what follows it. Each message carries `aria-posinset` (its position among the messages, from 1) and `aria-setsize` (their count, or `-1` while `hasOlder`).

Implementation: `src/components/chat-transcript/transcript-focus.ts`, `src/components/chat-transcript/transcript-tabbables.ts`, `src/components/chat-transcript/transcript-keyboard.ts`, `src/components/chat-transcript/transcript-runtime.ts`, `src/components/chat-transcript/transcript-context.ts`
Verification: `src/components/chat-transcript/transcript-keyboard.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-3.2 - Moving between messages

On a focused message, Up and Down shall move focus to the previous and next message and Home and End to the first and last, skipping the parts between messages and stopping at either end, and bring the newly focused message into view: just far enough to show it whole, or with its top at the top when it is taller than the view or for Home (a separator right before it comes into view with it), measured in the viewport's own pixels, also under an ancestor `transform: scale()`. Up and Down with Shift, Control, Alt or Meta retain their native behaviour.

Implementation: `src/components/chat-transcript/transcript-keyboard.ts`, `src/components/chat-transcript/transcript-commit.ts`, `src/components/chat-transcript/transcript-geometry.ts`
Verification: `src/components/chat-transcript/transcript-keyboard.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-3.3 - Entering a message

Enter on a focused message shall put its controls in the tab order and move focus to the first of them (a message without controls keeps focus). Inside, Tab and Shift+Tab cycle through the message's controls, wrapping at either end, a composite control such as a toolbar counting as its one tab stop, and a text control seeing the key first, so Tab moves on only when the control did not use it (a completion takes it) and no input method is composing; Escape returns focus to the message and takes its controls out of the tab order again, unless a control already handled it (`defaultPrevented`) or it belongs to an input method composition (`isComposing`, or key code 229), which leaves it to the input method in a field inside the message. Focusing a control inside a message by other means, such as a click, enters that message too. Keys from content portalled out of the message, such as an open menu, are left alone.

Implementation: `src/components/chat-transcript/transcript-keyboard.ts`, `src/components/chat-transcript/transcript-tabbables.ts`, `src/utils/tabbable.ts`
Verification: `src/components/chat-transcript/transcript-keyboard.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-3.4 - Leaving for the composer

Escape on a focused message (so a second Escape after leaving its controls) shall call `onEscape`, with which a chat moves focus to its composer; the key then goes no further, so an enclosing overlay stays open. Without `onEscape` the key is left to the page.

Implementation: `src/components/chat-transcript/transcript-keyboard.ts`
Verification: `src/components/chat-transcript/transcript-keyboard.test.tsx`

### UIC-CHAT-TRANSCRIPT-3.5 - Paging

Page Up and Page Down on a focused message shall scroll the viewport natively, so a message taller than the view can still be read; once scrolling has paused for 150 milliseconds, focus moves without scrolling to the first message whose top is in view, or to the message covering the top of the view. A page key that produces no movement expires after that same delay. Focus can move only if it is still on the initiating message. A blur, another key, a pointer press or a wheel event cancels the outstanding request.

Implementation: `src/components/chat-transcript/transcript-keyboard.ts`, `src/components/chat-transcript/transcript-sync.ts`, `src/components/chat-transcript/use-transcript.ts`, `src/components/chat-transcript/chat-transcript.tsx`
Verification: `src/components/chat-transcript/transcript-keyboard.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-3.6 - Announcing new messages

New messages shall be announced through a visually hidden polite live region (`ui-chat-transcript__announcer`, `role="status"`, after the log), never by making the feed live. A message that arrives (added after the messages already there, not the history present when the transcript mounts, older history added above, or another conversation's messages replacing every child) is announced as the provider's `newMessageAnnouncement`, from its author's name (`null` for a system notice) and its summary, or the text of the content element the message registers with the transcript (else the whole message's text); the reader's own (`sent`) messages are not announced, and a streaming message is announced once, when it completes. A streaming message awaiting a response uses its `summary`, when provided, to announce a concise prompt. This keeps the final announcement available when the stream completes. A completed message uses its own `summary` when provided, allowing the host to omit embedded control labels. An `error` takes priority over a new-message announcement even when `status` defaults to `complete`. A failure is announced by its `error` text, whoever wrote the message: when a message fails while it is mounted (its `error` appears or changes), a streaming reply out of view included, and when a message arrives already failed. A message that mounts with the error it had, as the history and a virtualized transcript's mounts do, is not announced again. Message and separator identities are distinct across renders, so an arriving message can take the previous key of the unread divider and still be announced and counted. A part that both lists share, such as the separator of a day, does not tell arrivals from older history: only a message that was there before does, so history loaded under that day's separator is older history, and children that share only parts with the ones before are another conversation. Announcements are at most one a second: the first is read at once, and what arrives in the next second is grouped into one announcement (several messages read as the provider's `newMessageCount`), together with any status, such as older messages loading, or what a part of a streaming message announces: its status line, a plan's step or a tool call's decision. Those parts have no live region of their own inside a transcript, since the message is busy while it streams. A repeated announcement still changes the region so it is read again. A transcript an `Activity` hides and shows again keeps announcing. Replacing every message starts a fresh conversation even without an explicit `conversationId`. The transcript clears the live text, queued messages and status notices, and the announcement timer. The next arrival in the new conversation can be announced immediately.

Implementation: `src/components/chat-transcript/transcript-announcer.tsx`, `src/components/chat-transcript/transcript-commit.ts`, `src/components/chat-transcript/transcript-items.ts`, `src/core/strings/chat.ts`
Verification: `src/components/chat-transcript/transcript-announcer.test.tsx`, `src/components/chat-transcript/transcript-items.test.ts`, `e2e/chat-transcript.spec.ts`, `src/components/chat-transcript/transcript-virtual.test.tsx`

### UIC-CHAT-TRANSCRIPT-3.7 - Messages register with the transcript

Each child is found by its `id` prop, else its React key, else its position (fragments are flattened into their children); that key is the message id the transcript's props and callbacks use (`highlightedMessageId`, `firstUnreadId`, `onRead`), except that a message registering its own `id` (its DOM id), such as a `ChatMessage` inside a wrapper component, is known by that id once it has mounted. A `ChatMessage` inside a transcript registers through context its `id`, its author's display name, origin and status (with an optional plain-text summary to announce) and the element holding its content, and takes from it the props for its `<article>`: the roving `tabindex`, `aria-posinset`, `aria-setsize` and `data-highlighted`. Outside a transcript a `ChatMessage` takes none of them. The transcript tells messages from the parts between them: `ChatDateSeparator`, `ChatUnreadDivider` and `ChatTypingIndicator` children are parts by their component, known before they ever mount, and any other child is a part once it has mounted without registering, so the unread count, `aria-posinset`, `aria-setsize` and Home count no separator a virtualized transcript has not mounted yet. A message keeps its key and id while it is unmounted, as a virtualized history unmounts it, until the conversation starts over (no message survives a change, but for the one renamed message of UIC-CHAT-TRANSCRIPT-1.5). The transcript then forgets every message that is not mounted, so a key or id an earlier conversation used means only what the current one makes it: a reused key can be a separator, and a reused id names the current message. Starting over also clears announcements, the older-history request, read and paging reports and their pending timers. The new conversation asks for its own history and reports what the reader sees. A new `conversationId` names the conversation explicitly and starts the transcript over even when the new messages reuse ids, separators or dates: every state the transcript keeps (its place, focus, measurements, paging, read state and timers) starts again, and nothing reports for the previous conversation. Updates within one conversation keep it.

Implementation: `src/components/chat-transcript/transcript-context.ts`, `src/components/chat-transcript/transcript-registry.ts`, `src/components/chat-transcript/transcript-runtime.ts`, `src/components/chat-transcript/transcript-items.ts`, `src/components/chat-transcript/chat-message.tsx`, `src/components/chat-transcript/chat-transcript.tsx`, `src/components/chat-transcript/transcript-announcer.tsx`, `src/components/chat-transcript/use-transcript.ts`
Verification: `src/components/chat-transcript/transcript-keyboard.test.tsx`, `src/components/chat-transcript/transcript-items.test.ts`, `src/components/chat-transcript/transcript-virtual.test.tsx`, `src/components/chat-transcript/transcript-history.test.tsx`, `src/components/chat-transcript/transcript-conversation-reset.test.tsx`, `src/components/chat-transcript/transcript-conversation.test.tsx`, `e2e/chat-transcript.spec.ts`, `src/components/chat/chat-instance-identity.test.tsx`, `src/components/chat-transcript/transcript-announcer.test.tsx`

## UIC-CHAT-TRANSCRIPT-4 - History and unread

### UIC-CHAT-TRANSCRIPT-4.1 - Loading older messages

While `hasOlder` is set and `isLoadingOlder` is not, the transcript shall call `onLoadOlder` once when the reader comes within one view's height of the top, by scrolling, moving focus or from the start when the messages do not fill that much, and again only after older messages arrived, loading ended, or the reader left that zone and came back. When `onLoadOlder` becomes available, the transcript shall check the current position without requiring a scroll. Replacing the callback or temporarily removing it does not renew an existing request. While `hasOlder` (or `isLoadingOlder`), `ui-chat-transcript__history` sits above the feed, so the reader at the top sees it; while `isLoadingOlder` it holds a [Spinner](PROGRESS-BAR.md) named by the provider's `loadingOlderMessages` string, the feed is busy (`aria-busy="true"`) and the announcer reads that string once; when older messages arrive it announces the provider's `olderMessagesLoaded` with their count. The transcript loads from its own scroll position rather than through a [Load More](LOAD-MORE.md) control: a button above the messages would be a second tab stop before the feed's, and focusing it would scroll to the top.

Implementation: `src/components/chat-transcript/transcript-sync.ts`, `src/components/chat-transcript/transcript-commit.ts`, `src/components/chat-transcript/transcript-parts.tsx`, `src/core/strings/chat.ts`, `src/components/chat-transcript/use-transcript.ts`
Verification: `src/components/chat-transcript/transcript-history.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-4.2 - Keeping the reader's place

While the reader is scrolled away from the bottom (and no message is anchored), content added or resized above the first message in view (older history, the loading indicator, a message that grew) shall leave that message where it was in the view, so the reader keeps their place and the focused message keeps focus. The place is kept against where the reader left it, so changes each too small to correct at once (under half a pixel) cannot add up to a visible drift. A transcript a host hides and shows again (a tab panel, a pane, a route) keeps its place too, at the bottom, on the anchored message or where the reader left it, whatever arrived meanwhile: while it draws nothing it measures nothing, moves nothing, keeps its mounted messages and asks for no older ones.

Implementation: `src/components/chat-transcript/transcript-scroll.ts`, `src/components/chat-transcript/use-transcript.ts`
Verification: `src/components/chat-transcript/transcript-history.test.tsx`, `src/components/chat-transcript/transcript-concealed.test.tsx`, `e2e/chat-transcript.spec.ts`, `e2e/chat-transcript-hidden.spec.ts`

### UIC-CHAT-TRANSCRIPT-4.3 - Highlighted message

When `highlightedMessageId` names a message (once it is among the children), the transcript shall scroll it to the middle of the view (its top to the top when it is taller than the view), focus it (unless the reader is typing in a field outside the transcript, such as a find box, which keeps focus) and publish `data-highlighted` on it while the prop names it. Changing the prop to another message moves there; the transcript does not clear it.

Implementation: `src/components/chat-transcript/transcript-commit.ts`, `src/components/chat-transcript/transcript-runtime.ts`, `src/components/chat-transcript/transcript-context.ts`
Verification: `src/components/chat-transcript/transcript-history.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-4.4 - New messages while away

Messages from others that arrive below the view while the reader is scrolled away shall be counted, and the jump button (UIC-CHAT-TRANSCRIPT-1.3) reads the provider's `newMessageCount` for them ("3 new messages") instead of `jumpToLatest`. A counted message the host takes out again leaves the count. Reaching the bottom, jumping or sending a message clears the count.

Implementation: `src/components/chat-transcript/transcript-commit.ts`, `src/components/chat-transcript/transcript-sync.ts`, `src/core/strings/chat.ts`
Verification: `src/components/chat-transcript/transcript-unread.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-4.5 - Unread bar

While `firstUnreadId` names a message wholly above the view, a bar (`ui-chat-transcript__unread`, before the log) shall read the provider's `unreadMessageCount` for the messages from that one to the end ("12 unread") and hold a `Button` with the `arrow-up` glyph reading the provider's `jumpToUnread`, described by the count. Pressing it brings the first unread message to the top of the view, with the part right before it (such as an unread divider), and focuses it. The transcript places nothing among the children itself.

Implementation: `src/components/chat-transcript/transcript-parts.tsx`, `src/components/chat-transcript/transcript-sync.ts`, `src/components/chat-transcript/use-transcript.ts`, `src/core/strings/chat.ts`
Verification: `src/components/chat-transcript/transcript-unread.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-4.6 - Read position

`onRead` shall receive the id of the newest message that has been in view (at least half of it, or half the view for a taller one) or focused, once it has stayed the newest seen for 500 uninterrupted milliseconds. Every candidate must meet the same visibility threshold. Two rows may each show less than half the view when separated by a divider, in which case neither qualifies. Removing the reported row preserves the read boundary at its closest surviving predecessor without reporting that predecessor again. Removing a pending row cancels its delay. Replacing the callback keeps the delay and reports to the latest committed handler.

Removing `onRead`, hiding the transcript in an `Activity`, making the log inert, hiding the page (a background tab or a minimized window) or suspending its loading boundary shall cancel an unsettled receipt. When reporting becomes possible again, the transcript checks the current view without waiting for a scroll. An eligible message gets a fresh 500 milliseconds. A reported position survives these interruptions, so only a newer message can trigger another receipt in that conversation.

Implementation: `src/components/chat-transcript/transcript-observers.ts`, `src/components/chat-transcript/transcript-sync.ts`, `src/components/chat-transcript/use-transcript.ts`, `src/components/chat-transcript/chat-transcript.tsx`, `src/components/chat-transcript/transcript-runtime.ts`
Verification: `src/components/chat-transcript/transcript-unread.test.tsx`, `src/components/chat-transcript/transcript-overlay.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-4.7 - View reports

`onViewChange` shall be called at once, without the read delay, with the id of the newest message the reader can see now (at least half of it in view, or half the view for a taller one) whenever that changes, and with `undefined` once they can see none: while the log is inert, the page is hidden, or a host hides the transcript (a tab or pane not selected, a hidden `Activity`), and when it unmounts. Showing it again reports the message in view. A [Chat](CHAT.md) moves its seen position on from these reports ([UIC-CHAT-46.3](CHAT.md#uic-chat-463---the-chat-moves-the-position-on)).

Implementation: `src/components/chat-transcript/transcript-sync.ts`, `src/components/chat-transcript/use-transcript.ts`, `src/components/chat-transcript/chat-transcript.tsx`
Verification: `src/components/chat-transcript/transcript-view.test.tsx`

## UIC-CHAT-TRANSCRIPT-5 - Conversation parts

### UIC-CHAT-TRANSCRIPT-5.1 - Quote

`ChatQuote` shall render the quoted message's `authorName` (`ui-chat-quote__author`, the provider's `unnamed` string for a blank name) and `excerpt` (`ui-chat-quote__excerpt`) in a `ui-chat-quote` `<blockquote>`. With `onPress` it is instead a React Aria button named by the provider string `chatQuoteLabel` (`Quote from Ana Lopez: …`, which holds the visible text), calling `onPress` on click, Enter or Space. The composer's reply banner reuses it.

Implementation: `src/components/chat-transcript/chat-quote.tsx`, `src/core/strings/chat-message.ts`
Verification: `src/components/chat-transcript/chat-quote.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-5.2 - Date separator

`ChatDateSeparator` shall render a `ui-chat-date-separator` that is a [Marker](MARKER.md) of variant `separator`, whose `MarkerContent` holds a [Relative Time](RELATIVE-TIME.md) (`ui-chat-date-separator__label`, without a tooltip) for the day of `date` (a `YYYY-MM-DD` date, or a date and time read as a day in the provider's time zone, the device's once the clock may be read and UTC on the server and while hydrating, as Relative Time reads today) against `getNow`: `Today`, `Yesterday`, or the full date in the provider's locale (`Saturday, April 18, 2026`). Its words move on at midnight. It has no role, so it may sit between the articles of a feed. An unreadable `date` renders nothing.

Implementation: `src/components/chat-transcript/chat-date-separator.tsx`
Verification: `src/components/chat-transcript/chat-date-separator.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-5.3 - Unread divider

`ChatUnreadDivider` shall render a `ui-chat-unread-divider` that is a [Marker](MARKER.md) of variant `separator`, holding the provider string `chatNewMessages` (`New messages`) in its `MarkerContent` (`ui-chat-unread-divider__label`). It has no role, so it may sit between the articles of a feed.

Implementation: `src/components/chat-transcript/chat-unread-divider.tsx`, `src/core/strings/chat-message.ts`
Verification: `src/components/chat-transcript/chat-unread-divider.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-5.4 - Typing indicator

`ChatTypingIndicator` shall render a `ui-chat-typing-indicator` with `role="status"`, so changes are announced politely. It says who is typing through the provider string `chatTyping` of their display names (`Ana is typing…`, `Ana and Ben are typing…`, `Ana and 2 others are typing…`). An assistant thinking shows inside its reply instead ([Chat Activity](CHAT.md) `ChatStatusLine`). The text sits in `ui-chat-typing-indicator__text` after `ui-chat-typing-indicator__dots`, a decorative element holding three `ui-chat-typing-indicator__dot` elements for a stylesheet to animate. With nobody typing it stays mounted, empty, and publishes `data-empty`, so the next change is announced.

Implementation: `src/components/chat-transcript/chat-typing-indicator.tsx`, `src/core/strings/chat-message.ts`
Verification: `src/components/chat-transcript/chat-typing-indicator.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-5.5 - Read receipts

`ChatReadReceipts` shall render an [Avatar Group](AVATAR-GROUP.md) (also carrying `ui-chat-read-receipts`) of the `readers` (each an `id` and avatar identity fields) at size `xs`, showing at most `maxVisible` avatars (3 by default) with a `+N` count, named by the provider string `chatSeenBy` of their display names (`Seen by Ana, Ben and 3 others`). Its avatars form one button that opens a popover listing every reader.

Implementation: `src/components/chat-transcript/chat-read-receipts.tsx`, `src/core/strings/chat-message.ts`
Verification: `src/components/chat-transcript/chat-read-receipts.test.tsx`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-5.6 - Hooks and caller attributes

`ChatQuote`, `ChatDateSeparator`, `ChatUnreadDivider`, `ChatTypingIndicator` and `ChatReadReceipts` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes and `id` to their roots.

Implementation: `src/components/chat-transcript/chat-quote.tsx`, `src/components/chat-transcript/chat-date-separator.tsx`, `src/components/chat-transcript/chat-unread-divider.tsx`, `src/components/chat-transcript/chat-typing-indicator.tsx`, `src/components/chat-transcript/chat-read-receipts.tsx`
Verification: `src/components/chat-transcript/chat-quote.test.tsx`, `src/components/chat-transcript/chat-date-separator.test.tsx`, `src/components/chat-transcript/chat-unread-divider.test.tsx`, `src/components/chat-transcript/chat-typing-indicator.test.tsx`, `src/components/chat-transcript/chat-read-receipts.test.tsx`

## UIC-CHAT-TRANSCRIPT-6 - Grouping

### UIC-CHAT-TRANSCRIPT-6.1 - Sequence

`groupChatMessages(messages, options)` shall turn messages, oldest first, each with an `id`, an optional `authorId`, a `createdAt` date and time, an optional `isSystem` and an optional `delivery`, into the sequence to render: a `date` item (the day as `YYYY-MM-DD`, keyed `date-<day>`) before the first message of each day, an `unread` item (keyed `unread`) before the message whose id is `options.firstUnreadId`, after that day's `date` item, and a `message` item (keyed by its id) for each message with its `groupPosition`. A message keeps its id as its key. When a divider's usual key belongs to any message or an earlier divider, it takes a spare key, stable for the same sequence. A message whose `createdAt` cannot be read starts no day.

Implementation: `src/components/chat-transcript/chat-grouping.ts`
Verification: `src/components/chat-transcript/chat-grouping.test.ts`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-6.2 - Groups

Consecutive messages by one author shall form a group while each was written within `options.maxGap` milliseconds (5 minutes by default) of the one before: `first`, any `middle`, then `last`; a message alone is `single`. A date change, the unread divider, a system notice, a message without an author or an unreadable time, and a failed send (`delivery: 'failed'`) each break the group; such a message is `single`.

Implementation: `src/components/chat-transcript/chat-grouping.ts`
Verification: `src/components/chat-transcript/chat-grouping.test.ts`, `e2e/chat-transcript.spec.ts`

### UIC-CHAT-TRANSCRIPT-6.3 - Local days

Days shall follow the calendar of `options.timeZone` (an IANA time zone the caller always gives: the reader's, from `useTimeZone`): a `createdAt` with an offset or `Z` is read as that instant, a floating one as wall time in the zone, so two messages either side of midnight in that zone fall on different days even when they are minutes apart.

Implementation: `src/components/chat-transcript/chat-grouping.ts`
Verification: `src/components/chat-transcript/chat-grouping.test.ts`

## Hooks

| Hook                              | Kind      | Values                                           | Description                                                                                     |
| --------------------------------- | --------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `ui-chat-transcript`              | root      |                                                  | The transcript's frame.                                                                         |
| `ui-chat-transcript__overlay`     | slot      |                                                  | Custom content over the log.                                                                    |
| `ui-chat-transcript__log`         | slot      |                                                  | The scrolling log (also `ui-scroll-region`).                                                    |
| `ui-chat-transcript__empty`       | slot      |                                                  | The empty state inside the log.                                                                 |
| `ui-chat-transcript__jump`        | slot      |                                                  | The jump to latest button (also `ui-button`).                                                   |
| `ui-chat-transcript__feed`        | slot      |                                                  | The `feed` of messages.                                                                         |
| `ui-chat-transcript__history`     | slot      |                                                  | Above the feed while older messages remain: the loading indicator.                              |
| `ui-chat-transcript__spacer`      | slot      |                                                  | In anchor mode: the space after the feed.                                                       |
| `ui-chat-transcript__unread`      | slot      |                                                  | The unread bar, with its jump button.                                                           |
| `ui-chat-transcript__announcer`   | slot      |                                                  | The visually hidden live region.                                                                |
| `data-empty`                      | state     | `true`                                           | On the transcript: there are no messages. On a typing indicator: nobody is typing.              |
| `data-inert`                      | state     | `true`                                           | The transcript log is unavailable.                                                              |
| `data-virtualized`                | state     | `true`                                           | On the transcript: it mounts only messages near view.                                           |
| `data-presentation`               | attribute | `embedded`, `framed`                             | On the transcript: the surface it sits in, or its own frame.                                    |
| `data-highlighted`                | state     | `true`                                           | On a message: the transcript's highlighted message.                                             |
| `ui-chat-message`                 | root      |                                                  | A message (`<article>`).                                                                        |
| `ui-chat-message__avatar`         | slot      |                                                  | The author's avatar (also `ui-avatar`).                                                         |
| `ui-chat-message__body`           | slot      |                                                  | The header, content, footer, reactions and readers.                                             |
| `ui-chat-message__header`         | slot      |                                                  | The author's name and the time.                                                                 |
| `ui-chat-message__author`         | slot      |                                                  | The author's name.                                                                              |
| `ui-chat-message__time`           | slot      |                                                  | The time (also `ui-relative-time`), in the header, the footer or the tooltip.                   |
| `ui-chat-message__content`        | slot      |                                                  | The message's bubble: its content, then its actions.                                            |
| `ui-chat-message__actions`        | slot      |                                                  | The message's actions, in the bubble after its content.                                         |
| `data-origin`                     | attribute | `sent`, `received`, `system`                     | On a message: who it is from, relative to the reader.                                           |
| `data-status`                     | attribute | `complete`, `streaming`, `error`, `cancelled`    | On a message: whether it is complete.                                                           |
| `data-variant`                    | attribute | `bubble`, `plain`                                | On a message: its content on a background, or as plain text.                                    |
| `data-width`                      | attribute | `inset`, `full`                                  | On a message: how wide it may grow, short of the far side or the whole width.                   |
| `data-collapse-footer-time`       | state     | `true`                                           | On a message: a footer holding only the time takes no room until it shows.                      |
| `data-streaming-caret`            | state     | `true`                                           | On a streaming received message that asked for the caret after its content.                     |
| `data-avatar-hidden`              | state     | `true`                                           | On a message: the caller hides the author's avatar.                                             |
| `ui-chat-message__quote`          | slot      |                                                  | The quoted message (also `ui-chat-quote`).                                                      |
| `ui-chat-message__footer`         | slot      |                                                  | A time placed in the footer, the markers and the delivery status, after the content.            |
| `data-time-only`                  | state     | `true`                                           | On the footer: it holds only the time, no marker or delivery status.                            |
| `ui-chat-message__edited`         | slot      |                                                  | The edited marker.                                                                              |
| `ui-chat-message__stopped`        | slot      |                                                  | The stopped marker of a cancelled message.                                                      |
| `ui-chat-message__delivery`       | slot      |                                                  | The delivery status of a message the reader sent.                                               |
| `ui-chat-message__delivery-icon`  | slot      |                                                  | The delivery status glyph (also `ui-glyph`).                                                    |
| `ui-chat-message__delivery-label` | slot      |                                                  | The delivery status words.                                                                      |
| `ui-chat-message__error`          | slot      |                                                  | The error and its Retry button.                                                                 |
| `ui-chat-message__retry`          | slot      |                                                  | The Retry button (also `ui-button`).                                                            |
| `ui-chat-message__reactions`      | slot      |                                                  | The reactions.                                                                                  |
| `ui-chat-message__readers`        | slot      |                                                  | Who has read up to the message.                                                                 |
| `data-group-position`             | attribute | `single`, `first`, `middle`, `last`              | On a message: its place in a run of messages by one author.                                     |
| `data-delivery`                   | attribute | `sending`, `sent`, `delivered`, `read`, `failed` | On a message: where a message the reader sent has got to.                                       |
| `data-deleted`                    | state     | `true`                                           | On a message: it was deleted.                                                                   |
| `data-spoken`                     | state     | `true`                                           | On a message: it was said in a voice session (`isSpoken`).                                      |
| `data-hovered`                    | state     | `true`                                           | On a message: a pointer rests on it. On a pressable quote: the pointer is over it (React Aria). |
| `data-focus-within`               | state     | `true`                                           | On a message: it or an element inside it has focus.                                             |
| `data-pressed`                    | state     | `true`                                           | On a pressable quote: it is pressed (React Aria).                                               |
| `data-focused`                    | state     | `true`                                           | On a pressable quote: it has focus (React Aria).                                                |
| `data-focus-visible`              | state     | `true`                                           | On a pressable quote: it has keyboard focus (React Aria).                                       |
| `ui-chat-quote`                   | root      |                                                  | A quoted message (`<blockquote>`, or a `<button>` with `onPress`).                              |
| `ui-chat-quote__author`           | slot      |                                                  | The quoted message's author.                                                                    |
| `ui-chat-quote__excerpt`          | slot      |                                                  | The quoted message's excerpt.                                                                   |
| `ui-chat-date-separator`          | root      |                                                  | A day marker between messages.                                                                  |
| `ui-chat-date-separator__label`   | slot      |                                                  | The day's words (also `ui-relative-time`).                                                      |
| `ui-chat-unread-divider`          | root      |                                                  | The marker before the first unread message.                                                     |
| `ui-chat-unread-divider__label`   | slot      |                                                  | The divider's words.                                                                            |
| `ui-chat-typing-indicator`        | root      |                                                  | Who is typing (`role="status"`).                                                                |
| `ui-chat-typing-indicator__dots`  | slot      |                                                  | The decorative dots.                                                                            |
| `ui-chat-typing-indicator__dot`   | slot      |                                                  | Each of the three dots.                                                                         |
| `ui-chat-typing-indicator__text`  | slot      |                                                  | Who is typing, in words.                                                                        |
| `ui-chat-read-receipts`           | root      |                                                  | The readers of a message (also `ui-avatar-group`).                                              |
| `data-delivery-presentation`      | attribute | `label`, `fade`                                  | Message delivery presentation.                                                                  |
| `data-message-id`                 | attribute |                                                  | Logical message identity inside a transcript, independent of generated DOM id.                  |
