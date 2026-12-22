'use client';

import { type ReactNode, type RefObject, useRef } from 'react';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { useFileDrop } from '../../utils/use-file-drop.js';
import { useCompactRow } from './composer-compact-row.js';
import {
  ComposerControlsContext,
  useComposerControls,
  useControlRegistry,
} from './composer-controls.js';
import { composerHooks as hooks } from './composer-hooks.js';
import type { ComposerKeys } from './composer-keys.js';
import { ComposerMenuButton } from './composer-menu.js';
import type { MessageComposerToken } from './composer-message.js';
import { ComposerSendControl } from './composer-tools.js';
import type { MessageComposerSharedProps } from './message-composer.js';

/** What the frame needs from the composer's input, plain or rich. */
export interface ComposerFrameModel {
  /** The current draft or edit session. */
  owner: object;
  isEditing: boolean;
  canSubmit: boolean;
  isSubmitting: boolean;
  submit: () => void;
  /** The chords that send now; the first shows on the send button. */
  keys: ComposerKeys;
  /** Inserts text at the caret, as a chosen emoji. */
  insertText: (text: string) => void;
  /** Inserts a mention or command at the caret: a pill in the rich composer, its text in the plain one. */
  insertPill: (pill: Pick<MessageComposerToken, 'kind' | 'id' | 'label' | 'recordType'>) => void;
  focusInput: () => void;
}

interface ComposerFrameProps {
  props: MessageComposerSharedProps;
  rootRef: RefObject<HTMLDivElement | null>;
  model: ComposerFrameModel;
  /** The input and its completion list. */
  children: ReactNode;
}

/**
 * The composer around its input: the banner, the attachments, the input, then the row of the host's
 * controls at its start and end, with the send button last unless the host placed it, and a "+"
 * menu button first when there are menu sections and the host placed none. Files dragged
 * onto it, pasted or chosen go to `onAttach`.
 */
export function ComposerFrame({ props, rootRef, model, children }: ComposerFrameProps) {
  const { className, id, banner, attachments, startControls, endControls } = props;
  const isDisabled = Boolean(props.isDisabled);
  const drop = useFileDrop(isDisabled ? undefined : props.onAttach);
  const footerRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const isCompact = useCompactRow(footerRef, [startRef, endRef]);
  const sendButtons = useControlRegistry();
  const menuButtons = useControlRegistry();
  const controls = useComposerControls({
    props,
    model,
    rootRef,
    isCompact,
    isDisabled,
    registerSendButton: sendButtons.register,
    registerMenuButton: menuButtons.register,
  });
  const addsMenuButton = !menuButtons.hasHostControl && Boolean(props.menuSections?.length);
  const data = {
    pending: Boolean(props.isPending),
    disabled: isDisabled,
    editing: model.isEditing,
    submitting: model.isSubmitting,
    dropTarget: drop.isDropTarget,
    compact: isCompact,
  };
  return (
    <div {...hooks.root({ className, props, data })} id={id} ref={rootRef} {...drop.dropProps}>
      {isEmptyNode(banner) ? null : <div {...hooks.slot('banner')}>{banner}</div>}
      {isEmptyNode(attachments) ? null : <div {...hooks.slot('attachments')}>{attachments}</div>}
      {children}
      <ComposerControlsContext value={controls}>
        <div {...hooks.slot('footer')} ref={footerRef}>
          <div {...hooks.slot('start')} ref={startRef}>
            {addsMenuButton ? <ComposerMenuButton sections={[]} /> : null}
            {startControls}
          </div>
          <div {...hooks.slot('end')} ref={endRef}>
            {endControls}
            {sendButtons.hasHostControl ? null : <ComposerSendControl composer={controls} />}
          </div>
        </div>
      </ComposerControlsContext>
    </div>
  );
}
