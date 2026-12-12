'use client';

import { useEffect, useId, useState } from 'react';
import { useText } from '../../core/provider.js';
import { chatWidgetStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import { isThenable } from '../../utils/is-thenable.js';
import { useLatest } from '../../utils/use-latest.js';
import { useRemovalFocus } from '../../utils/use-removal-focus.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import type { ChatComposerOptions } from './chat-composer.js';
import type { ChatQueuedMessage } from './chat-controller.js';
import { chatHooks as hooks } from './chat-hooks.js';
import type { ChatProgress } from './chat-progress.js';
import { ChatQueueItem } from './chat-queue-item.js';
import { useQueueReorder } from './chat-queue-reorder.js';
import type { ChatState } from './use-chat-state.js';

const noQueue: readonly ChatQueuedMessage[] = [];

interface ChatQueueProps {
  options: Pick<
    ChatComposerOptions,
    'conversationId' | 'queue' | 'onQueueChange' | 'onSteer' | 'onQueuedEditChange' | 'onSendError'
  >;
  /** The chat's state: the edit, and the composer that focus goes to when the last message leaves. */
  state: Pick<ChatState, 'editing' | 'startEdit' | 'cancelEdit' | 'composerRef'>;
  /** Shows the host's answer under way above the composer while it takes time. */
  track: ChatProgress['track'];
  removals: ChatQueueRemovals;
}

interface PendingQueueAction {
  id: string;
  conversationId: string | undefined;
}

/** The conversation may switch away and back while the host still owns an action. */
function usePendingQueueActions(conversationId: string | undefined) {
  const [pending, setPending] = useState<readonly PendingQueueAction[]>([]);
  const hold = <T,>(id: string, result: T): T => {
    if (!isThenable(result)) return result;
    const entry = { conversationId, id };
    setPending((list) => [...list, entry]);
    const release = () => setPending((list) => list.filter((item) => item !== entry));
    result.then(release, release);
    return result;
  };
  const ids = new Set(
    pending.filter((item) => item.conversationId === conversationId).map((item) => item.id),
  );
  return { ids, hold };
}

interface ChatQueueRemovals {
  isRemoving: (id: string) => boolean;
  /** A saved edit, reorder or removal must not bring back a message still being removed. */
  without: (queue: readonly ChatQueuedMessage[]) => readonly ChatQueuedMessage[];
  hold: <T>(id: string, result: T) => T;
}

export function useChatQueueRemovals(conversationId: string | undefined): ChatQueueRemovals {
  const { ids, hold } = usePendingQueueActions(conversationId);
  return {
    isRemoving: (id) => ids.has(id),
    without: (queue) => (ids.size === 0 ? queue : queue.filter((entry) => !ids.has(entry.id))),
    hold,
  };
}

function useSteering(options: ChatQueueProps['options'], track: ChatProgress['track']) {
  const { ids, hold } = usePendingQueueActions(options.conversationId);
  const steer = (id: string) => hold(id, track('steer', options.onSteer?.(id)));
  const [steeringId] = ids;
  return { steeringId, steer };
}

/**
 * Tells the host which queued message the composer edits, and when the edit ends: only on a real
 * change, so a handler written inline never hears the edit end and start again on each render.
 */
function useQueuedEditReport(
  editingId: string | undefined,
  onQueuedEditChange: ((id: string | undefined) => void) | undefined,
) {
  const latestReport = useLatest(onQueuedEditChange);
  useEffect(() => {
    if (editingId === undefined) return undefined;
    // The end goes to the handler of the render that ends the edit.
    const report = (id: string | undefined) => latestReport.current?.(id);
    report(editingId);
    return () => report(undefined);
  }, [editingId, latestReport]);
}

/**
 * The messages waiting for the running reply to end, in the order they will go out, each with its
 * text and files, Steer (send it now), Edit (in the composer) and Remove. Focus stays in the list as
 * messages leave it. The message the composer edits has no Steer, and the host hears which one it
 * is, so an unsaved edit is never sent or lost; removing it ends the edit at once. A steer or a
 * removal the host takes time to accept shows its button busy, and a steer marks its message.
 */
export function ChatQueue({ options, state, track, removals }: ChatQueueProps) {
  const { queue = noQueue, onQueueChange, onSteer, onQueuedEditChange } = options;
  const editingId = state.editing?.kind === 'queued' ? state.editing.id : undefined;
  const { cancelEdit, composerRef } = state;
  const strings = useText(chatWidgetStrings, commonStrings, contentStrings);
  useQueuedEditReport(editingId, onQueuedEditChange);
  const labelId = useId();
  const removal = useRemovalFocus(queue, composerRef);
  const { steeringId, steer } = useSteering(options, track);
  const reorder = useQueueReorder(
    queue,
    onQueueChange
      ? (next) => {
          try {
            const result = onQueueChange(removals.without(next));
            if (isThenable(result))
              // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into a message here.
              void Promise.resolve(result).catch((error: unknown) => {
                if (!options.onSendError) throw error;
                options.onSendError(error);
              });
          } catch (error) {
            if (!options.onSendError) throw error;
            options.onSendError(error);
          }
        }
      : undefined,
  );
  if (queue.length === 0) return null;
  return (
    <div {...hooks.slot('queue')}>
      <VisuallyHidden as="div" id={labelId} className={hooks.slotClass('queue-label')}>
        {strings.chatQueuedMessages(queue.length)}
      </VisuallyHidden>
      <ol {...hooks.slot('queue-list')} aria-labelledby={labelId}>
        {queue.map((entry, index) => (
          <ChatQueueItem
            key={JSON.stringify([options.conversationId, entry.id])}
            isRemoving={removals.isRemoving(entry.id)}
            entry={entry}
            position={index + 1}
            isEditing={entry.id === editingId}
            isSteering={entry.id === steeringId}
            isSteerDisabled={steeringId !== undefined && steeringId !== entry.id}
            reorder={reorder}
            onSteer={
              onSteer && entry.id !== editingId
                ? () => {
                    removal.willRemove(entry.id);
                    return steer(entry.id);
                  }
                : undefined
            }
            onEdit={
              onQueueChange ? () => state.startEdit({ kind: 'queued', id: entry.id }) : undefined
            }
            onRemove={
              onQueueChange
                ? () => {
                    removal.willRemove(entry.id);
                    if (entry.id === editingId) cancelEdit();
                    const rest = removals.without(queue).filter((item) => item.id !== entry.id);
                    return removals.hold(entry.id, track('remove', onQueueChange(rest)));
                  }
                : undefined
            }
            onError={options.onSendError}
            registerRemove={(button) => removal.register(entry.id, button)}
          />
        ))}
      </ol>
    </div>
  );
}
