'use client';
import {
  type Ref,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { CallbackResult } from '../../core/props.js';
import { useStorage } from '../../core/provider.js';
import { useIsClient } from '../../utils/use-is-client.js';
import { useLatest } from '../../utils/use-latest.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import type {
  MessageComposerContent,
  MessageComposerEditResult,
  MessageComposerHandle,
  MessageComposerInsertResult,
  MessageComposerRange,
  RichMessageComposerProps,
} from '../message-composer/rich/rich-message-composer.js';
import { toComposerTokens, toDisplayTokens } from './chat-model.js';
import type { ChatTextToken } from './chat-parts.js';

/**
 * What `insertToken` did: `inserted`, or why it changed nothing: the chat now shows an
 * `other-conversation` than the one asked for or the handle was made for, the composer is
 * `disabled`, is `editing` a message, is `submitting` a message the host has not accepted yet, or
 * is `unavailable` (a chat without `onSend` has no composer).
 */
export type ChatComposerInsertResult = MessageComposerInsertResult | 'other-conversation';

/**
 * Saves the reader's edit of a message: its new text with its mentions and commands. A returned
 * promise holds the composer's message until it settles, as `onSend` does.
 */
export type ChatMessageTextHandler = (
  messageId: string,
  text: string,
  tokens: readonly ChatTextToken[],
) => CallbackResult;

/** A conversation's draft: its text and tokens, as `onSend` would receive them in its message. */
export interface ChatDraft {
  conversationId: string | undefined;
  text: string;
  tokens: ChatTextToken[];
}

/** Where `insertToken` may insert. */
export interface ChatComposerInsertOptions {
  /** Inserts only while the chat shows this conversation. */
  conversationId?: string | undefined;
}

/**
 * What a selection or range edit did: `applied`, or why it changed nothing: as for `insertToken`,
 * or `invalid` for a range outside the shown message's text.
 */
export type ChatComposerEditResult = MessageComposerEditResult | 'other-conversation';

/** What replaces a range of the composer's text: plain text, or text with its own tokens. */
export type ChatComposerContent = string | { text: string; tokens: readonly ChatTextToken[] };

/** What a host's own controls call on a chat's composer, through `composerHandleRef`. */
export interface ChatComposerHandle {
  /**
   * Adds a token to the conversation's draft as a pill at the caret, or where the caret was when
   * the composer lost focus, else at the end, keeping the rest of the draft and the reply's quote;
   * then focuses the composer. A handle serves the conversation it was made for.
   */
  insertToken: (
    token: Omit<ChatTextToken, 'start' | 'end'>,
    options?: ChatComposerInsertOptions,
  ) => ChatComposerInsertResult;
  /**
   * Adds several tokens where `insertToken` adds one, in order, each its own pill followed by a
   * space, as one undo step, such as people picked in a directory; then focuses the composer with
   * the caret after the last. Nothing is inserted when the chat refuses.
   */
  insertTokens: (
    tokens: readonly Omit<ChatTextToken, 'start' | 'end'>[],
    options?: ChatComposerInsertOptions,
  ) => ChatComposerInsertResult;
  /** The shown conversation's draft as it is now. */
  getDraft: () => ChatDraft;
  /**
   * The composer's selection in its shown message's text (`MessageComposerHandle`), or `null` for
   * another conversation or without a composer.
   */
  getSelection: (options?: ChatComposerInsertOptions) => MessageComposerRange | null;
  /** Selects a range of the composer's shown message without taking focus. */
  setSelection: (
    range: MessageComposerRange,
    options?: ChatComposerInsertOptions,
  ) => ChatComposerEditResult;
  /** Replaces a range of the draft's text with text or a fragment, as one undo step. */
  replaceRange: (
    range: MessageComposerRange,
    content: ChatComposerContent,
    options?: ChatComposerInsertOptions,
  ) => ChatComposerEditResult;
  /** Replaces the composer's selection, or where it was when it lost focus. */
  replaceSelection: (
    content: ChatComposerContent,
    options?: ChatComposerInsertOptions,
  ) => ChatComposerEditResult;
}

/** The chat props for the host's own controls outside the chat. */
export interface ChatDraftOptions {
  /** Receives `insertToken` and `getDraft`, for the host's own controls outside the chat. */
  composerHandleRef?: Ref<ChatComposerHandle> | undefined;
  /** Called with the conversation's draft when it loads and after each edit, as when a pill is added or removed. */
  onDraftChange?: ((draft: ChatDraft) => void) | undefined;
  /** The composer's text box id, apart from the chat's own `id`. */
  composerInputId?: string | undefined;
  /** The composer's `onPaste`: sees text pasted into the composer first (`RichMessageComposer`). */
  onComposerPaste?: RichMessageComposerProps['onPaste'];
  /** The composer's `onSelectionChange`: the selection in the shown message's text. */
  onComposerSelectionChange?: RichMessageComposerProps['onSelectionChange'];
  /** Host vocabularies for the composer, each opened by its own character (`RichMessageComposer`). */
  triggers?: RichMessageComposerProps['triggers'];
}

/** The composer props that `ChatDraftOptions` forwards. */
export function toComposerDraftProps(options: ChatDraftOptions) {
  return {
    inputId: options.composerInputId,
    onPaste: options.onComposerPaste,
    onSelectionChange: options.onComposerSelectionChange,
    triggers: options.triggers,
  };
}

interface ChatComposerHandleOptions {
  handleRef: Ref<ChatComposerHandle> | undefined;
  conversationId: string | undefined;
  onDraftChange: ((draft: ChatDraft) => void) | undefined;
  focusComposer: () => void;
}

function toChatDraft(draft: { text: string; tokens: readonly ChatTextToken[] }) {
  return { text: draft.text, tokens: toDisplayTokens(draft.tokens) };
}

/** The composer's draft as the chat reports it, for the conversation it shows. */
function readChatDraft(
  composer: MessageComposerHandle | null,
  conversationId: string | undefined,
): ChatDraft {
  return { conversationId, ...toChatDraft(composer?.getDraft() ?? { text: '', tokens: [] }) };
}

/** Content as the composer takes it: tokens by their bare labels. */
function toComposerContent(content: ChatComposerContent): MessageComposerContent {
  if (typeof content === 'string') return content;
  return { text: content.text, tokens: toComposerTokens(content.tokens) };
}

/**
 * Gives `handleRef` a handle bound to the shown conversation. The composer's edits report
 * through `reportDraft`. Read the shown value when a save settles.
 */
export function useChatComposerHandle(options: ChatComposerHandleOptions) {
  const { handleRef, conversationId } = options;
  const composerRef = useRef<MessageComposerHandle>(null);
  const latest = useLatest(options);
  useImperativeHandle(handleRef, () => {
    /** The composer, while the chat shows the conversation asked for and the handle's own. */
    const reach = (insert: ChatComposerInsertOptions | undefined) => {
      const shown = latest.current.conversationId;
      const asked = insert?.conversationId ?? conversationId;
      if (shown !== conversationId || asked !== shown) return 'other-conversation' as const;
      return composerRef.current ?? ('unavailable' as const);
    };
    const edit = (
      insert: ChatComposerInsertOptions | undefined,
      run: (composer: MessageComposerHandle) => ChatComposerEditResult,
    ): ChatComposerEditResult => {
      const composer = reach(insert);
      return typeof composer === 'string' ? composer : run(composer);
    };
    const insertTokens = (
      tokens: readonly Omit<ChatTextToken, 'start' | 'end'>[],
      insert: ChatComposerInsertOptions | undefined,
    ): ChatComposerInsertResult => {
      const composer = reach(insert);
      if (typeof composer === 'string') return composer;
      const result = composer.insertTokens(toComposerTokens(tokens));
      if (result === 'inserted' && tokens.length > 0) latest.current.focusComposer();
      return result;
    };
    return {
      insertToken: (token, insert) => insertTokens([token], insert),
      insertTokens,
      getDraft: () => readChatDraft(composerRef.current, latest.current.conversationId),
      getSelection: (insert) => {
        const composer = reach(insert);
        return typeof composer === 'string' ? null : composer.getSelection();
      },
      setSelection: (range, insert) => edit(insert, (composer) => composer.setSelection(range)),
      replaceRange: (range, content, insert) =>
        edit(insert, (composer) => composer.replaceRange(range, toComposerContent(content))),
      replaceSelection: (content, insert) =>
        edit(insert, (composer) => composer.replaceSelection(toComposerContent(content))),
    };
  }, [conversationId, composerRef, latest]);
  const reportDraft = (draft: { text: string; tokens: readonly ChatTextToken[] }) =>
    latest.current.onDraftChange?.({ conversationId, ...toChatDraft(draft) });
  return { composerRef, reportDraft, readShown: () => composerRef.current?.getValue() };
}

interface DraftLoadProps {
  composerRef: RefObject<MessageComposerHandle | null>;
  conversationId: string | undefined;
  onDraftChange: (draft: ChatDraft) => void;
}

/**
 * The previous editor can flush its last write during teardown, after this one read storage.
 * Wait for usePersistentState's layout correction before reporting the loaded draft. Only this
 * observer needs a second render, and only when the host listens for draft changes.
 */
export function ChatDraftLoad({ composerRef, conversationId, onDraftChange }: DraftLoadProps) {
  const isClient = useIsClient();
  const adapter = useStorage();
  const owner = useShallowStable({
    conversationId,
    storage: conversationId === undefined ? undefined : adapter,
  });
  const report = useLatest(onDraftChange);
  const [loaded, setLoaded] = useState<typeof owner | null>(null);
  useLayoutEffect(() => {
    if (isClient && composerRef.current) setLoaded(owner);
  }, [composerRef, isClient, owner]);
  const reported = useRef<typeof owner | null>(null);
  useEffect(() => {
    const composer = composerRef.current;
    if (!composer || loaded !== owner || reported.current === owner) return;
    reported.current = owner;
    report.current(readChatDraft(composer, owner.conversationId));
  }, [composerRef, loaded, owner, report]);
  return null;
}
