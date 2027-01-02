'use client';

import { ProseMirror } from '@handlewithcare/react-prosemirror';
import type { EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { type RefObject, useCallback, useMemo } from 'react';
import { attachPastedFiles } from '../../../utils/use-file-drop.js';
import { useLatest } from '../../../utils/use-latest.js';
import {
  decoratePlaceholder,
  domSelectionEvents,
  useEditable,
  useSyncedEditorState,
} from '../../rich-text-editor/rich-text-editor.js';
import { composerHooks as hooks } from '../composer-hooks.js';
import type { ComposerKeys } from '../composer-keys.js';
import { isSameMessage, type MessageComposerMessage } from '../composer-message.js';
import { withWebLinks } from '../composer-web-links.js';
import type { ComposerState } from '../use-composer-state.js';
import { createComposerPlugins, createComposerState, pastePlainText } from './composer-commands.js';
import { readTextSelection, replaceMessageRange, replaceShownMessage } from './composer-edits.js';
import { createFieldPlugin, type PlainField } from './composer-field.js';
import { parseComposerMessage, serializeComposerDocument } from './composer-markdown.js';
import { createPendingPastePlugin, pasteThroughHost } from './composer-paste.js';
import {
  composerNodeViews,
  ComposerPillContext,
  type ComposerPillOptions,
} from './composer-pill.js';
import { composerSchema, type PillAttributes } from './composer-schema.js';
import { RichComposerContent } from './rich-content.js';
import type { RichMessageComposerProps } from './rich-message-composer.js';

/** What the frame's tools call on the editor. */
export interface RichEditorHandle {
  insertText: (text: string) => void;
  insertPill: (pill: PillAttributes) => void;
  /** Adds pills at the caret, or after the selection, as one undo step of its own. */
  addPills: (pills: readonly PillAttributes[]) => void;
  /** Adds images on a line of their own at the caret, or at a place in the text (`pos`). */
  addImages: (pills: readonly PillAttributes[], pos?: number) => void;
  focus: () => void;
  /** Reads or edits through the mounted editor's view. */
  withView: <T>(run: (view: EditorView) => T) => T;
}

export interface RichComposerEditorProps {
  props: RichMessageComposerProps;
  state: ComposerState<MessageComposerMessage>;
  keys: ComposerKeys;
  /** The standalone field's draft and source together identify its current suggestions. */
  fieldOwner?: object | undefined;
  field?: PlainField | undefined;
  rootRef: RefObject<HTMLDivElement | null>;
  handleRef: RefObject<RichEditorHandle | null>;
  /** Focuses the editable once its view exists, which can be after the host's mount effects. */
  autoFocus?: boolean | undefined;
  /** Draws the images written in the text. */
  renderImage?: ComposerPillOptions['renderImage'];
}

const placeholderClass = hooks.slotClass('placeholder');

/** One plugin lives for the draft's history, even when its source changes. */
function useFieldSource(field: PlainField | undefined) {
  const fieldRef = useLatest(field);
  return useCallback(() => fieldRef.current, [fieldRef]);
}

/**
 * The engine state, kept in step with the composer's message: an edit reports the new message, and
 * a message that differs from the shown document (sent, recalled, edited, restored) replaces it
 * with a fresh history and the caret at the end. Another owner of the message (draft key, storage
 * or edit) starts a fresh history too, even when its text is the same.
 */
function useComposerEditorState(
  {
    value,
    setValue: onChange,
    owner,
  }: Pick<ComposerState<MessageComposerMessage>, 'value' | 'setValue' | 'owner'>,
  field?: PlainField,
) {
  const getField = useFieldSource(field);
  const format = field ? 'plain' : 'markdown';
  const plugins = useMemo(
    () => [
      ...createComposerPlugins(composerSchema, format),
      format === 'plain' ? createFieldPlugin(getField) : createPendingPastePlugin(),
    ],
    [format, getField],
  );
  const parse = (message: MessageComposerMessage) =>
    createComposerState(parseComposerMessage(message, format), plugins);
  return useSyncedEditorState({
    schema: composerSchema,
    value,
    onChange,
    parse,
    serialize: serializeComposerDocument,
    isEqual: isSameMessage,
    // A value from outside keeps the selection's place in the text (UIC-MESSAGE-COMPOSER-4.11).
    replace: (current, message) => replaceShownMessage(current, parse(message)),
    owner,
  });
}

/**
 * Pastes text with a reference chip over each web address in it, the text as pasted
 * (UIC-MESSAGE-COMPOSER-4.17); returns `false` for text without one.
 */
function pasteWebLinks(view: EditorView, text: string): boolean {
  const fragment = withWebLinks({ text, tokens: [] });
  if (fragment.tokens.length === 0) return false;
  const range = readTextSelection(view.state);
  view.dispatch(replaceMessageRange(view.state, { range, fragment }));
  return true;
}

/**
 * Pasted files go to `onAttach`; pasted text goes to the host's `onPaste` first, then, with
 * `webLinks`, with its web addresses as chips, else in as plain text, keeping its spacing.
 */
function usePasteHandlers(
  props: RichMessageComposerProps,
  state: ComposerState<MessageComposerMessage>,
) {
  const latest = useLatest({ props, state });
  const handlePaste = useCallback(
    (view: EditorView, event: ClipboardEvent) => {
      const { isDisabled, onAttach, onPaste } = latest.current.props;
      if (attachPastedFiles(event, isDisabled ? undefined : onAttach)) return true;
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (!text) return false;
      const { owner } = latest.current.state;
      // A late answer edits only the draft it was pasted into, while the composer still takes edits.
      const isCurrent = () => {
        const now = latest.current;
        return now.state.owner === owner && !now.props.isDisabled && !now.state.isSubmitting;
      };
      if (onPaste && pasteThroughHost(view, text, { onPaste, isCurrent })) return true;
      if (latest.current.props.webLinks && pasteWebLinks(view, text)) return true;
      pastePlainText(view, text);
      return true;
    },
    [latest],
  );
  // Dropped files are the composer's to attach; the document keeps only dropped text.
  const handleDrop = useCallback(
    (_view: EditorView, event: DragEvent) =>
      Boolean(latest.current.props.onAttach) && (event.dataTransfer?.files.length ?? 0) > 0,
    [latest],
  );
  return { handlePaste, handleDrop };
}

/** The rich composer's ProseMirror editor, in step with the composer's message. */
export function RichComposerEditor(editor: RichComposerEditorProps) {
  const { props, state, renderImage } = editor;
  const isEditable = !props.isDisabled;
  const synced = useComposerEditorState(state, editor.field);
  const paste = usePasteHandlers(props, state);
  const editable = useEditable(isEditable);
  const { placeholder } = props;
  const decorations = useCallback(
    (current: EditorState) => decoratePlaceholder(current, placeholder, placeholderClass),
    [placeholder],
  );
  const pills = useMemo(
    () => ({ getReference: props.getReference, isEditable, triggers: props.triggers, renderImage }),
    [props.getReference, isEditable, props.triggers, renderImage],
  );
  return (
    <ComposerPillContext value={pills}>
      <ProseMirror
        nodeViewComponents={composerNodeViews}
        state={synced.state}
        dispatchTransaction={synced.dispatchTransaction}
        editable={editable}
        decorations={decorations}
        handlePaste={editor.field ? undefined : paste.handlePaste}
        handleDrop={paste.handleDrop}
        handleDOMEvents={domSelectionEvents}
      >
        <RichComposerContent {...editor} />
      </ProseMirror>
    </ComposerPillContext>
  );
}
