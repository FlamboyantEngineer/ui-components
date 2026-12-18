'use client';
import { useMemo } from 'react';
import { useTimeZone } from '../../core/clock.js';
import { readOwn } from '../../utils/read-own.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import {
  ChatDateSeparator,
  type ChatSequenceItem,
  ChatUnreadDivider,
  groupChatMessages,
} from '../chat-transcript/chat-transcript.js';
import type { ChatProps } from './chat.js';
import type { ChatMessageDisplayOptions } from './chat-message-display.js';
import {
  type ChatMessageContext,
  ChatMessageView,
  type ChatRenderOptions,
} from './chat-message-view.js';
import { listReaders } from './chat-model.js';
import type { ChatMessageData } from './chat-parts.js';
import type { ChatState } from './use-chat-state.js';

function drawsAlike(before: ChatRenderOptions, after: ChatRenderOptions): boolean {
  if (
    before.getNow !== after.getNow ||
    before.getReference !== after.getReference ||
    before.renderPart !== after.renderPart ||
    before.toolGroupLabels !== after.toolGroupLabels
  )
    return false;
  if (before.toolRenderers === after.toolRenderers) return true;
  const tools = Object.entries(before.toolRenderers ?? {});
  const next = after.toolRenderers ?? {};
  return (
    tools.length === Object.keys(next).length &&
    tools.every(([name, renderer]) => {
      const other = readOwn(next, name);
      return other?.render === renderer.render && other.replaces === renderer.replaces;
    })
  );
}

/** An unchanged layout can serve edits and stream updates, including a replaced tail. */
function keepsGroups(before: readonly ChatMessageData[], next: readonly ChatMessageData[]) {
  if (before.length !== next.length) return false;
  return before.every((message, index) => {
    const other = next[index];
    return (
      message === other ||
      (other !== undefined &&
        message.id === other.id &&
        message.createdAt === other.createdAt &&
        message.authorId === other.authorId &&
        message.delivery === other.delivery)
    );
  });
}

export function useSequence(
  {
    props,
    context,
    display,
  }: { props: ChatProps; context: ChatMessageContext; display: ChatMessageDisplayOptions },
  expanded: ChatState['expanded'],
) {
  const { messages, firstUnreadId, readPositions, currentUserId, groupGap } = props;
  const { participants } = context;
  const timeZone = useTimeZone();
  const { renderPart, getReference, toolRenderers, toolGroupLabels, getNow } = props;
  const rendering = useEqualValue(
    { renderPart, getReference, toolRenderers, toolGroupLabels, getNow },
    drawsAlike,
  );
  // A token changes a message's contents, not its position. Always read content from
  // the current array, even when the grouped layout and its ID index can be reused.
  const layout = useEqualValue(messages, keepsGroups);
  const sequence = useMemo(
    () => groupChatMessages(layout, { firstUnreadId, timeZone, maxGap: groupGap }),
    [layout, firstUnreadId, timeZone, groupGap],
  );
  const indexes = useMemo(() => new Map(layout.map((message, i) => [message.id, i])), [layout]);
  const byId = {
    get(id: string) {
      const index = indexes.get(id);
      return index === undefined ? undefined : messages[index];
    },
  };
  const readers = useMemo(
    () => listReaders(readPositions, participants, currentUserId),
    [readPositions, participants, currentUserId],
  );
  const renderItem = (item: ChatSequenceItem<ChatMessageData>) => {
    if (item.kind === 'date') {
      return <ChatDateSeparator key={item.key} date={item.date} getNow={getNow} />;
    }
    if (item.kind === 'unread') return <ChatUnreadDivider key={item.key} />;
    const message = byId.get(item.key);
    if (!message) return null;
    return (
      <ChatMessageView
        key={item.key}
        message={message}
        canRetry={
          (message.status === 'error' || message.delivery === 'failed') &&
          (props.canRetry?.(message) ?? true)
        }
        groupPosition={item.groupPosition}
        quoted={message.replyTo === undefined ? undefined : byId.get(message.replyTo)}
        readers={readers.get(message.id)}
        expandedParts={readOwn(expanded, message.id)}
        context={context}
        rendering={rendering}
        display={display}
      />
    );
  };
  return { sequence, renderItem, byId };
}
