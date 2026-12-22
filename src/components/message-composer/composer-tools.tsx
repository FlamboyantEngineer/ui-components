'use client';

import { useLayoutEffect } from 'react';
import {
  AttachGlyph,
  CloseGlyph,
  EmojiGlyph,
  SaveGlyph,
  SendGlyph,
  StopGlyph,
} from '../../core/glyphs.js';
import { mergeClassNames } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, composerStrings, contentStrings } from '../../core/strings/index.js';
import { FileTrigger } from '../../primitives/index.js';
import { useActiveAfter } from '../../utils/use-delayed-flag.js';
import { attachChosenFiles } from '../../utils/use-file-drop.js';
import { useFocusHandback } from '../../utils/use-focus-handback.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { Button } from '../button/button.js';
import { EmojiPickerTrigger } from '../emoji-picker/emoji-picker.js';
import {
  type ComposerControlsValue,
  composerSubmittingDelay,
  useComposerControlsValue,
} from './composer-controls.js';
import { composerHooks as hooks } from './composer-hooks.js';

export type MessageComposerAttachButtonProps = RefProps<HTMLButtonElement> & BaseProps;

export type MessageComposerEmojiButtonProps = RefProps<HTMLButtonElement> & BaseProps;

export type MessageComposerSendButtonProps = RefProps<HTMLButtonElement> & BaseProps;

/** What the action button does: send, stop the pending reply, or save the edited message. */
type ComposerActionMode = 'send' | 'stop' | 'save';

function toActionMode(composer: ComposerControlsValue): ComposerActionMode {
  if (composer.isEditing) return 'save';
  // A composer that sends while pending offers Stop only while there is nothing to send or waiting.
  const isSending = composer.allowsPendingSubmit && (composer.canSubmit || composer.isSubmitting);
  return composer.isPending && composer.onStop && !isSending ? 'stop' : 'send';
}

/**
 * Opens the system file chooser and hands the chosen files to the composer's `onAttach`; without
 * `onAttach` it renders nothing.
 */
export function MessageComposerAttachButton(props: MessageComposerAttachButtonProps) {
  const strings = useText(commonStrings, composerStrings, contentStrings);
  const composer = useComposerControlsValue('MessageComposerAttachButton');
  const { onAttach } = composer;
  if (!onAttach) return null;
  return (
    <FileTrigger
      key={composer.filePickerKey}
      allowsMultiple
      onSelect={(list) => attachChosenFiles(list, onAttach)}
    >
      <Button
        {...props}
        className={mergeClassNames(hooks.slotClass('attach'), props.className)}
        icon={AttachGlyph}
        label={strings.attachFiles}
        size="sm"
        isDisabled={composer.isDisabled}
      />
    </FileTrigger>
  );
}

/**
 * Opens the emoji picker; the chosen emoji (or a custom emoji's `:shortcode:`) goes in at the
 * caret, and focus goes back to the text once the picker has closed.
 */
export function MessageComposerEmojiButton(props: MessageComposerEmojiButtonProps) {
  const strings = useText(commonStrings, composerStrings, contentStrings);
  const composer = useComposerControlsValue('MessageComposerEmojiButton');
  const { ref: returnFocusRef, request: returnFocus } = useFocusHandback(composer.focusInput);
  const { ref } = props;
  const buttonRef = useMergedRefs(returnFocusRef, ref);
  return (
    <EmojiPickerTrigger
      isDisabled={composer.isDisabled}
      onSelect={(selection) => {
        composer.insertText(
          selection.kind === 'native' ? selection.unicode : `:${selection.emoji.shortcode}:`,
        );
        returnFocus();
      }}
    >
      <Button
        {...props}
        ref={buttonRef}
        className={mergeClassNames(hooks.slotClass('emoji'), props.className)}
        icon={EmojiGlyph}
        label={strings.insertEmoji}
        size="sm"
        isDisabled={composer.isDisabled}
      />
    </EmojiPickerTrigger>
  );
}

/** Leaves edit mode without saving. */
function CancelButton({ composer }: { composer: ComposerControlsValue }) {
  const strings = useText(commonStrings, composerStrings, contentStrings);
  return (
    <Button
      className={hooks.slotClass('cancel')}
      icon={CloseGlyph}
      label={strings.cancel}
      variant="secondary"
      isDisabled={composer.isDisabled}
      preventFocusOnPress
      onPress={composer.onCancel}
    />
  );
}

/**
 * Cancel while editing, then the send button, Stop while a stoppable reply is pending, or Save
 * while editing: one button that keeps focus as it switches. It shows itself busy once a sent
 * message has waited `composerSubmittingDelay` for the host.
 */
export function ComposerSendControl({
  composer,
  ...props
}: MessageComposerSendButtonProps & { composer: ComposerControlsValue }) {
  const strings = useText(commonStrings, composerStrings, contentStrings);
  const { isDisabled } = composer;
  const mode = toActionMode(composer);
  const isStop = mode === 'stop';
  const isReplyPending = composer.isPending && !composer.allowsPendingSubmit;
  // A sent message the host takes time to accept shows the button busy, after a short delay.
  const isWaiting = useActiveAfter(composer.isSubmitting, composerSubmittingDelay);
  return (
    <>
      {composer.isEditing ? <CancelButton composer={composer} /> : null}
      <Button
        {...props}
        className={mergeClassNames(hooks.slotClass('action'), props.className)}
        icon={{ send: SendGlyph, stop: StopGlyph, save: SaveGlyph }[mode]}
        label={strings[mode]}
        variant={isStop ? 'secondary' : 'primary'}
        shortcut={isStop ? undefined : composer.submitShortcut}
        // A tooltip in both states keeps one button, so keyboard focus on it survives the switch.
        tooltip={isStop ? strings.stop : undefined}
        isPending={!isStop && (isReplyPending || isWaiting)}
        pendingLabel={isWaiting ? strings[mode === 'save' ? 'saving' : 'sending'] : undefined}
        isDisabled={isDisabled || (!isStop && !composer.canSubmit)}
        focusableWhenDisabled={!isDisabled}
        preventFocusOnPress
        onPress={isStop ? composer.onStop : composer.submit}
      />
    </>
  );
}

/**
 * The composer's send button where the host places it among the controls, so the composer adds none
 * of its own: Send, Stop or Save, after Cancel while editing.
 */
export function MessageComposerSendButton(props: MessageComposerSendButtonProps) {
  const composer = useComposerControlsValue('MessageComposerSendButton');
  const { registerSendButton } = composer;
  useLayoutEffect(registerSendButton, [registerSendButton]);
  return <ComposerSendControl {...props} composer={composer} />;
}
