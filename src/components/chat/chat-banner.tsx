'use client';

import { CloseGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import {
  chatWidgetStrings,
  commonStrings,
  contentStrings,
  richTextStrings,
} from '../../core/strings/index.js';
import { Button } from '../button/button.js';
import { ChatQuote, type ChatQuoteData } from '../chat-transcript/chat-transcript.js';
import type { ChatComposerProps } from './chat-composer.js';
import { chatHooks as hooks } from './chat-hooks.js';
import { readMessageExcerpt } from './chat-message-words.js';
import type { ChatMessageData } from './chat-parts.js';

/** What the banner above the composer's input says, and how it ends. */
interface BannerContent {
  label: string;
  quote?: Omit<ChatQuoteData, 'messageId'> | undefined;
  onCancel?: (() => void) | undefined;
}

/** The banner above the input: the message being replied to, or what is being edited. */
export function useBanner(
  props: Pick<ChatComposerProps, 'state' | 'participants' | 'textFormat'>,
  replied: ChatMessageData | undefined,
): BannerContent | undefined {
  const strings = useText(chatWidgetStrings, commonStrings, contentStrings, richTextStrings);
  const { state, participants, textFormat } = props;
  if (state.editing) {
    const isQueued = state.editing.kind === 'queued';
    return { label: isQueued ? strings.chatEditingQueued : strings.chatEditingMessage };
  }
  if (!replied) return undefined;
  const author = participants.get(replied.authorId ?? '');
  const excerpt = readMessageExcerpt(replied, textFormat, (names) =>
    strings.itemList(names, 'unit'),
  );
  return {
    label: strings.chatReplyingTo,
    quote: { authorName: author?.name ?? '', excerpt },
    onCancel: state.cancelReply,
  };
}

export function ComposerBanner({ id, banner }: { id: string; banner: BannerContent }) {
  const strings = useText(chatWidgetStrings, contentStrings, richTextStrings);
  return (
    <>
      <div id={id} {...hooks.slot('banner')}>
        <span {...hooks.slot('banner-label')}>{banner.label}</span>
        {banner.quote ? <ChatQuote {...banner.quote} /> : null}
      </div>
      {banner.onCancel ? (
        <Button
          icon={CloseGlyph}
          label={strings.chatCancelReply}
          size="sm"
          className={hooks.slotClass('banner-cancel')}
          onPress={banner.onCancel}
        />
      ) : null}
    </>
  );
}
