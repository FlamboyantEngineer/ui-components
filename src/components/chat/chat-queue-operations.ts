import type { ChatQueuedMessage, ChatQueueOperation } from './chat-controller.js';

/** The queue once `operation` is done. */
export function applyQueueOperation(
  queue: readonly ChatQueuedMessage[],
  operation: ChatQueueOperation,
): readonly ChatQueuedMessage[] {
  if (operation.type === 'remove') return queue.filter((entry) => entry.id !== operation.id);
  if (operation.type === 'reorder') {
    const places = new Map(operation.ids.map((id, index) => [id, index]));
    const placeOf = (entry: ChatQueuedMessage) => places.get(entry.id) ?? places.size;
    return queue.toSorted((left, right) => placeOf(left) - placeOf(right));
  }
  const { id, text, tokens, attachments } = operation;
  return queue.map((entry) => {
    if (entry.id !== id) return entry;
    const edited = { ...entry, text, tokens };
    if (attachments.length || entry.attachments) edited.attachments = attachments;
    return edited;
  });
}
