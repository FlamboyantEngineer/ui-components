# Chat integration

## Composable assistant thread

The [assistant thread lab](../labs/assistant-chat.html) uses `MessageScrollerProvider`, `MessageScroller`, and `MessageScrollerItem` from `/message-scroller`. Give the viewport a bounded height through its containing layout and a label. Pass a stable `messageId` to each row and mark the reader's rows with `scrollAnchor`. With `autoScroll` enabled, a new turn starts at its prompt and follows the reply once it fills the viewport. Scroll away to pause and use `MessageScrollerButton` to return. Use a conversation key on the provider to reset its scroll and announcement state when switching threads.

Use `Message` and `Bubble` parts for layout. `ChatParts` from `/chat/parts` renders Markdown and activity from a host's typed parts. Pass `isStreaming` on a row through its lifetime. While the reply waits for an inline approval or answer, pass `aria-busy={false}` on the item so assistive technology can reach the request.

A native form with `InputGroup`, `InputGroupTextarea`, `InputGroupAddon`, and `InputGroupButton` composes the plain prompt. The `usePromptSubmission` hook from `/message-composer` handles the keyboard and draft lifecycle. The host supplies the draft, the submission callback, and the pending state. These entries work without the rich editor peers. The [lab source](../labs/src/assistant-chat-cases.tsx) shows the entire composition with a scripted transport.

## Embedded Chat

The reference stylesheet supports a bounded flex-column panel containing `LoadingRegion` and `Chat`. Give the host panel a height (or a bounded flex share) and `min-height: 0`; do the same for any intervening host flex items. The region's own content wrapper fills and shrinks automatically. Page placement, sidebar widths and application breakpoints belong to the host. Header titles truncate while actions remain available. Jump to latest is centered. Use `composerEndControls` for trailing controls; start and end follow the document direction, including after wrapping.

```tsx
<LoadingRegion isLoading={isLoading}>
  <Chat
    {...conversation}
    presentation="embedded"
    receivedVariant="plain"
    thinkingUntil="content"
    thinkingIcon={null}
    showHeaderIdentity={false}
    composerEndControls={<ChatModelPicker models={models} />}
    deliveryPresentation="fade"
    placeholder={(hint) => `Write a follow-up · ${hint.text}`}
  />
</LoadingRegion>
```

Omitting `thinkingIcon` shows text alone while thinking and adds a spinner while writing. Pass `true` to show the spinner in both states, `null` to hide it or a custom node to replace it. Status text, announcements and busy state are independent of that decoration. `ChatHeader.showIdentity` controls the same identity when composing a header separately. Message avatars remain governed by `showAvatars`.

`deliveryPresentation: 'label' | 'fade'` defaults to label. Fade dims the content of a sent message with `delivery: 'sending'` and keeps its Sending label visually hidden for assistive technology. The host owns delivery state; update it to sent, delivered, read or failed when the transport settles. The normal appearance and error/retry controls return on settlement. Composer acceptance progress and message delivery are distinct states.

## Transcript overlay and Copy

`Chat` and `ChatTranscript` accept the same overlay props. A waiting card can sit above the messages without a portal or manual updates to `inert`. Give the status its own accessible text, separate from the controls. Use `LoadingCard` for a progress indicator or `LoadingOverlay` for a cover with no custom controls.

```tsx
<Chat
  {...conversation}
  isTranscriptInert={waiting}
  transcriptOverlay={
    waiting && (
      <section aria-label="Availability check">
        <p role="status">Checking departures…</p>
        <Button onPress={stop}>Stop</Button>
      </section>
    )
  }
  allowsCopy
/>
```

The composer and header remain usable. An inert transcript hides its jump buttons, pauses read receipts and groups new message announcements until the reader can interact again. Leave `isTranscriptInert` off for a nonblocking overlay. The reference sheet positions `.ui-chat-transcript__overlay` over the transcript. A custom stylesheet can use a relatively positioned transcript root and an absolutely positioned overlay with `inset: 0`.

Use `<Chat {...conversation} allowsCopy />` for the built-in clipboard action without an empty `onCopy` handler. A supplied `onCopy` still enables Copy and receives the message ID after success. Set `allowsCopy={false}` to hide it even when a listener is supplied.

## Standalone results

Keep significant result labels outside automatic tool groups with an explicit grouping policy. Ordinary tool calls still group consecutively.

```tsx
const result: ChatToolCallPart = {
  type: 'tool-call',
  id: 'check-result',
  name: 'check_items',
  label: '80 new check errors',
  kind: 'command',
  status: 'failed',
  grouping: 'standalone',
  defaultExpanded: false,
  result: numberedLiteralDetails,
};
```

Full Chat renders the row directly and retains the reader's expansion by conversation, message and part ID across polling and virtual unmounts. Set `activityTimePlacement="none"` to omit timestamps on activity-only messages. Separate `ChatParts` compositions can control expansion through `expandedParts` and `onExpandedPartsChange`. Pending questions inside full Chat also retain partial answers, the current step and in-flight submissions. Tool denial forms retain their text and open state without stealing focus on remount. A conversation change starts these choices afresh, even when IDs repeat.

## Immediate replies and hints

```ts
onSendNow?: (message: ChatOutgoingMessage) => void | Promise<unknown>;

interface ChatComposerHint {
  action: 'send' | 'queue' | 'steer' | 'save';
  shortcut: string | undefined;
  sendNowShortcut: string | undefined;
  text: string;
}

placeholder?: string | ((hint: ChatComposerHint) => string);
```

An active quote reaches `onSendNow` through both the immediate chord and automatic steering. A synchronous return accepts at once and clears the submitted draft and quote. A returned promise delays acceptance until resolution. A throw or rejection preserves the draft and quote; `onSendError` handles the error. A later draft or conversation is protected from a late settlement.

```tsx
<Chat
  {...conversation}
  onSendNow={(message) => transport.acceptImmediate(message)}
  placeholder={(hint) => `${emptyDraftLabel} · ${hint.text}`}
/>
```

The hint uses the resolved send options, pending/automatic steering and edit mode, touch-pointer rules, provider messages and platform key names (Command on macOS). Quotes use the same effective mode. The host supplies its own empty-draft wording instead of repeating submission rules.

## Queue ownership

`queue` holds messages waiting for dispatch. Keep these separate from `messages` until they go out. `useChatController` already does this. The reorder handle supports pointer and keyboard dragging. The menu offers Edit and Steer sends a queued message immediately.

For local state, keep using `onQueueChange={setQueue}`. A server-backed queue can replace `onQueueChange={(next) => save(diff(queue, next))}` with a handler that reads the second argument, a `ChatQueueOperation`.

```tsx
<Chat
  {...conversation}
  queue={queue}
  onQueueChange={(_next, operation) => {
    switch (operation.type) {
      case 'edit':
        return transport.edit(
          operation.id,
          operation.text,
          operation.tokens,
          operation.attachments,
        );
      case 'remove':
        return transport.remove(operation.id);
      case 'reorder':
        return transport.reorder(operation.ids);
    }
  }}
  onSteer={(id) => transport.steer(id)}
  onSendNow={(message) => transport.acceptImmediate(message)}
  onSendError={showError}
/>
```

Return a promise to hold the action until acceptance. A throw or rejection goes to `onSendError` and keeps a failed edit available. Update the controlled queue from the accepted response. The host decides how to order concurrent writes and handle retries. The first argument always gives the proposed list, excluding rows still being removed from this conversation. Reorder IDs follow the same order. Steer and Send now each call only their own handler.

An edit includes the complete token and file lists, even when only the files changed. Existing draft files stay separate. Removing a queued file is local until Save. Files added to `attachments` during an edit join it once complete. Use unique IDs and clear saved uploads in the host when applying the operation. A host using `useChatController` can forward both arguments to `controller.props.onQueueChange(next, operation)` to do this automatically. Incomplete uploads and files added before cancel remain in the host's draft.

## Polling identities

Retain equal immutable JSON messages at the transport boundary before passing them to Chat. The library does not deep-compare arbitrary message values on every render: custom parts, renderer inputs, tool arguments and results may hold non-JSON values with semantics that serialization cannot capture. A public generic JSON cache would misleadingly accept these through `ChatMessageData`, or require a second message schema solely for caching. This adapter therefore remains with the transport owner; application context and other snapshot caches remain there too.

The lab's `retainChatSnapshot` demonstrates stable-ID lookup and complete JSON serialization comparison for its JSON-only fixture, keeping order, edits, removals and streaming changes. Such an adapter requires immutable snapshots and unique IDs. JSON cannot represent functions, React elements, symbols, cycles, BigInt or non-finite numbers; omission of undefined properties and object key ordering must follow the transport's own canonical serialization contract. Never apply JSON equality to arbitrary React values or mutate retained objects. With stable messages, Chat's memoized views avoid historical renders while typing or receiving an unchanged snapshot; its virtual window bounds mounted content, while search still examines full message data.
