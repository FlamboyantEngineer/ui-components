import type { CallbackResult } from '../../core/props.js';
import { isThenable } from '../../utils/is-thenable.js';
import {
  isSameMessage,
  type MessageComposerMessage,
} from '../message-composer/composer-message.js';
import type { RichMessageComposerProps } from '../message-composer/rich/rich-message-composer.js';
import type { ChatComposerOptions, ChatComposerProps } from './chat-composer.js';
import type { ChatComposerHint } from './chat-composer-hint.js';
import type { ChatQueueOperation } from './chat-controller.js';
import type { ChatOutgoingMessage } from './chat-conversation.js';
import { toDisplayTokens } from './chat-model.js';
import type { ChatProgress } from './chat-progress.js';

type Submit = NonNullable<RichMessageComposerProps['onSubmit']>;
type QueueEdit = Extract<ChatQueueOperation, { type: 'edit' }>;

interface SendContext {
  track: ChatProgress['track'];
  readShown: () => MessageComposerMessage | undefined;
  saveQueued: ((operation: QueueEdit) => CallbackResult) | undefined;
  attachments: QueueEdit['attachments'];
  steers: boolean;
}

/** Runs `onAccepted` once the host accepts: at once, or when its promise resolves. */
export function whenAccepted(result: CallbackResult, onAccepted: () => void) {
  if (isThenable(result)) return Promise.resolve(result).then(onAccepted);
  onAccepted();
  return undefined;
}

/** A temporarily missing handler leaves the editor open with Save unavailable. */
function createSave(
  { options, state }: ChatComposerProps,
  { readShown, saveQueued, attachments, track }: SendContext,
): Submit | undefined {
  const { editing, session } = state;
  if (!editing) return undefined;
  const save: ChatComposerOptions['onEdit'] =
    editing.kind === 'message'
      ? options.onEdit
      : saveQueued &&
        ((id, text, tokens) => saveQueued({ type: 'edit', id, text, tokens, attachments }));
  if (!save) return undefined;

  return (message) => {
    const result = save(editing.id, message.text, toDisplayTokens(message.tokens));
    return track(
      'save',
      whenAccepted(result, () => {
        const shown = readShown();
        if (!shown || isSameMessage(shown, message)) state.endEdit(options.conversationId, session);
      }),
    );
  };
}

export interface ChatSubmission {
  action: ChatComposerHint['action'];
  onSubmit: Submit | undefined;
  onSubmitNow?: Submit | undefined;
}

/** The button, keyboard, placeholder and acceptance indicator share one dispatch decision. */
export function resolveChatSubmission(
  props: ChatComposerProps,
  context: SendContext,
): ChatSubmission {
  const { options, state } = props;
  if (state.editing) return { action: 'save', onSubmit: createSave(props, context) };
  const { isPending, onQueueChange, onSend, onSendNow } = options;
  const send = (
    action: 'send' | 'queue' | 'steer',
    handler: ChatComposerOptions['onSend'],
  ): Submit | undefined =>
    handler &&
    (({ text, tokens }) => {
      const message: ChatOutgoingMessage = { text, tokens: toDisplayTokens(tokens) };
      if (state.replyingId !== null) message.replyTo = state.replyingId;
      return context.track(action, handler(message));
    });
  const onSubmitNow = send('steer', onSendNow);
  if (isPending && context.steers) return { action: 'steer', onSubmit: onSubmitNow, onSubmitNow };
  const action = isPending && onQueueChange ? 'queue' : 'send';
  return { action, onSubmit: send(action, onSend), onSubmitNow };
}
