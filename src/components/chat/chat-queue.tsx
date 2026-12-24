'use client';

import { useEffect, useId } from 'react';
import { useText } from '../../core/provider.js';
import { chatWidgetStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import { placeBeside } from '../../utils/list-moves.js';
import { useLatest } from '../../utils/use-latest.js';
import { useRemovalFocus } from '../../utils/use-removal-focus.js';
import { useRowReorder } from '../../utils/use-row-drag.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import type { ChatComposerOptions, ChatComposerProps } from './chat-composer.js';
import type { ChatQueuedMessage, ChatQueueOperation } from './chat-controller.js';
import { chatHooks as hooks } from './chat-hooks.js';
import { type ChatProgress, useWaitingActions } from './chat-progress.js';
import { ChatQueueItem } from './chat-queue-item.js';
import { applyQueueOperation } from './chat-queue-operations.js';
import { whenAccepted } from './chat-submit.js';
import type { ChatState } from './use-chat-state.js';

const noQueue: readonly ChatQueuedMessage[] = [];

interface ChatQueueProps {
  options: ChatComposerOptions;
  state: Pick<ChatState, 'startEdit' | 'composerRef'>;
  actions: ReturnType<typeof useChatQueueActions>;
}

export type QueueRowAction = Exclude<ChatQueueOperation['type'], 'reorder'> | 'steer';

type WaitingAction = ChatQueueOperation | { type: 'steer'; id: string };

/** A queue action only holds its own row, or the reorder handles, in the conversation where it started. */
export function useChatQueueActions(
  { options, state }: ChatComposerProps,
  track: ChatProgress['track'],
) {
  const editingId = state.editing?.kind === 'queued' ? state.editing.id : undefined;
  const { conversationId, queue = noQueue, onQueueChange, onSteer, onSendError } = options;
  const { waiting, hold } = useWaitingActions<WaitingAction>(conversationId);
  const busy = new Map<string, QueueRowAction>();
  let isReordering = false;
  let steeringId: string | undefined;
  // The queue once every waiting change is done, so the next change does not undo one of them.
  let available = queue;
  for (const action of waiting) {
    if (action.type === 'reorder') isReordering = true;
    else busy.set(action.id, action.type);
    if (action.type === 'steer') steeringId = action.id;
    else available = applyQueueOperation(available, action);
  }
  const save =
    onQueueChange &&
    ((operation: Extract<ChatQueueOperation, { type: 'edit' }>) =>
      hold(operation, onQueueChange(applyQueueOperation(available, operation), operation)));
  const remove = (id: string) => {
    const operation = { type: 'remove', id } as const;
    const next = applyQueueOperation(available, operation);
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
  const reorder = useRowReorder({
    dragKind: 'chat-queue',
    keys: available.map((entry) => entry.id),
    onMove: ({ key, targetKey, position }) => {
      const landing = { keys: [key], targetKey, position };
      void actions.reorder(placeBeside(available, landing, (entry) => entry.id));
    },
  });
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
            reorder={onQueueChange ? reorder : null}
            isReordering={actions.isReordering}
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
