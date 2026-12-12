'use client';

import { useEffect, useId, useState } from 'react';
import type { CallbackResult } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatWidgetStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import { isThenable } from '../../utils/is-thenable.js';
import { useLatest } from '../../utils/use-latest.js';
import { useRemovalFocus } from '../../utils/use-removal-focus.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import type { ChatComposerOptions, ChatComposerProps } from './chat-composer.js';
import type { ChatQueuedMessage, ChatQueueOperation } from './chat-controller.js';
import { chatHooks as hooks } from './chat-hooks.js';
import type { ChatProgress } from './chat-progress.js';
import { ChatQueueItem } from './chat-queue-item.js';
import { useQueueReorder } from './chat-queue-reorder.js';
import { whenAccepted } from './chat-submit.js';
import type { ChatState } from './use-chat-state.js';

const noQueue: readonly ChatQueuedMessage[] = [];

interface ChatQueueProps {
  options: ChatComposerOptions;
  state: Pick<ChatState, 'startEdit' | 'composerRef'>;
  actions: ReturnType<typeof useChatQueueActions>;
}

export type QueueRowAction = Exclude<ChatQueueOperation['type'], 'reorder'> | 'steer';

interface Waiting {
  conversationId: string | undefined;
  action: { type: QueueRowAction; id: string } | { type: 'reorder' };
}

/** A queue action only holds its own row, or the reorder handles, in the conversation where it started. */
export function useChatQueueActions(
  { options, state }: ChatComposerProps,
  track: ChatProgress['track'],
) {
  const editingId = state.editing?.kind === 'queued' ? state.editing.id : undefined;
  const { conversationId, queue = noQueue, onQueueChange, onSteer, onSendError } = options;
  const [waiting, setWaiting] = useState<readonly Waiting[]>([]);
  const busy = new Map<string, QueueRowAction>();
  let isReordering = false;
  let steeringId: string | undefined;
  for (const entry of waiting) {
    if (entry.conversationId !== conversationId) continue;
    const { action } = entry;
    if (action.type === 'reorder') isReordering = true;
    else busy.set(action.id, action.type);
    if (action.type === 'steer') steeringId = action.id;
  }
  // A change made while a removal waits must not put that message back in the queue.
  const available = queue.filter((entry) => busy.get(entry.id) !== 'remove');
  const hold = (action: Waiting['action'], result: CallbackResult) => {
    if (!isThenable(result)) return result;
    const request = { conversationId, action };
    setWaiting((list) => [...list, request]);
    const settle = () => setWaiting((list) => list.filter((item) => item !== request));
    result.then(settle, settle);
    return result;
  };
  const save =
    onQueueChange &&
    ((operation: Extract<ChatQueueOperation, { type: 'edit' }>) => {
      const { id, text, tokens, attachments } = operation;
      const next = available.map((entry) => {
        if (entry.id !== id) return entry;
        const edited = { ...entry, text, tokens };
        if (attachments.length || entry.attachments) edited.attachments = attachments;
        return edited;
      });
      return hold(operation, onQueueChange(next, operation));
    });
  const remove = (id: string) => {
    const next = available.filter((item) => item.id !== id);
    const operation = { type: 'remove', id } as const;
    const result = hold(operation, track('remove', onQueueChange?.(next, operation)));
    if (id !== editingId) return result;
    return whenAccepted(result, () => state.endEdit(conversationId, state.session));
  };
  // The drag has no Button or composer to report the host's errors.
  const reorder = async (next: readonly ChatQueuedMessage[]) => {
    const operation = { type: 'reorder', ids: next.map((item) => item.id) } as const;
    try {
      await hold(operation, track('save', onQueueChange?.(next, operation)));
    } catch (error) {
      if (!onSendError) throw error;
      onSendError(error);
    }
  };
  const steer = (id: string) => hold({ type: 'steer', id }, track('steer', onSteer?.(id)));
  const pendingEdit = editingId === undefined ? undefined : busy.get(editingId);
  return {
    available,
    busy,
    save,
    remove,
    steer,
    reorder,
    steeringId,
    isReordering,
    editingId,
    pendingEdit,
  };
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

/** The queued messages above the composer. Focus stays in the list as messages leave it. */
export function ChatQueue({ options, state, actions }: ChatQueueProps) {
  const { queue = noQueue, onQueueChange, onSteer, onQueuedEditChange } = options;
  const { editingId } = actions;
  const strings = useText(chatWidgetStrings, commonStrings, contentStrings);
  useQueuedEditReport(editingId, onQueuedEditChange);
  const labelId = useId();
  const removal = useRemovalFocus(queue, state.composerRef);
  const { available, busy, steeringId } = actions;
  const reorder = useQueueReorder(
    available,
    onQueueChange
      ? (next) => {
          void actions.reorder(next);
        }
      : undefined,
    actions.isReordering,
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
            key={entry.id}
            entry={entry}
            position={index + 1}
            isEditing={entry.id === editingId}
            isDisabled={Boolean(options.isDisabled)}
            pending={busy.get(entry.id)}
            isSteerDisabled={steeringId !== undefined && steeringId !== entry.id}
            reorder={reorder}
            onSteer={
              onSteer && entry.id !== editingId
                ? () => {
                    removal.willRemove(entry.id);
                    return actions.steer(entry.id);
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
                    return actions.remove(entry.id);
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
