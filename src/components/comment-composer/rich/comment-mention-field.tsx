'use client';

// The comment composer's text box with mentions, on the rich composer's editor and its trigger
// completions (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-2).

import { useContext, useMemo } from 'react';
import { useText } from '../../../core/provider.js';
import type { TextOfModules } from '../../../core/strings.js';
import { commonStrings, contentStrings } from '../../../core/strings/index.js';
import { Avatar } from '../../avatar/avatar.js';
import type { MessageComposerMessage } from '../../message-composer/composer-message.js';
import {
  type MessageComposerTrigger,
  RichMessageField,
} from '../../message-composer/rich/rich-message-composer.js';
import {
  canMentionAt,
  type CommentMentionFieldProps,
  type CommentMentions,
  type CommentTextSegment,
  type MentionCandidate,
  parseMentions,
  toMentionKey,
} from '../comment-mentions.js';
import { StandInContext } from '../deferred-mentions.js';

/** The trigger id the mention tokens carry in the editor. */
const mentionTrigger = 'mention';

/**
 * A suggestion for a candidate: its name, picture and second line (with a group's member count),
 * and the token it inserts.
 */
function toSuggestion(
  candidate: MentionCandidate,
  mentions: CommentMentions,
  strings: TextOfModules<[typeof commonStrings, typeof contentStrings]>,
) {
  let text: string;
  try {
    text = mentions.serialize(candidate);
  } catch {
    // One unsupported entry must not hide the other matches.
    return [];
  }
  const count = candidate.count === undefined ? null : strings.mentionGroupCount(candidate.count);
  const description = [candidate.description, count].filter(Boolean).join(' · ');
  return {
    id: toMentionKey(candidate.id, candidate.kind),
    label: candidate.name,
    text,
    description: description || undefined,
    icon: <Avatar name={candidate.name} src={candidate.avatar} size="xs" decorative />,
  };
}

/** `@` as a trigger whose source is the host's search. */
function toMentionTrigger(
  mentions: CommentMentions,
  strings: TextOfModules<[typeof commonStrings, typeof contentStrings]>,
): MessageComposerTrigger {
  return {
    id: mentionTrigger,
    character: '@',
    // A full name holds spaces; a spaced query that finds nobody closes the list.
    allowsSpaces: true,
    getCompletions: (query, { signal }) =>
      mentions
        .search(query, signal)
        .then((candidates) =>
          candidates.flatMap((candidate) => toSuggestion(candidate, mentions, strings)),
        ),
  };
}

/** The draft as the editor holds it: its text, with each mention a token over its raw text. */
function toMessage(text: string, segments: readonly CommentTextSegment[]): MessageComposerMessage {
  const message: MessageComposerMessage = { text, tokens: [] };
  let at = 0;
  for (const segment of segments) {
    const start = text.indexOf(segment.text, at);
    if (start < 0) break;
    at = start + segment.text.length;
    if (segment.kind === 'mention') {
      message.tokens.push({
        start,
        end: at,
        kind: 'trigger',
        id: toMentionKey(segment.id, segment.mentionKind),
        label: segment.name,
        trigger: mentionTrigger,
      });
    }
  }
  return message;
}

/** A local edit and the subsequent controlled render share one parse of the same draft. */
function createReader(parse: CommentMentions['parse']) {
  let last: MessageComposerMessage | undefined;
  return (text: string) => {
    if (last?.text !== text) last = toMessage(text, parse(text));
    return last;
  };
}

/** The text box with mentions, as `createCommentMentions` draws it. */
export function CommentMentionField({
  field,
  mentions,
}: {
  field: CommentMentionFieldProps;
  mentions: CommentMentions;
}) {
  const strings = useText(commonStrings, contentStrings);
  const triggers = useMemo(() => [toMentionTrigger(mentions, strings)], [mentions, strings]);
  const { value } = field;
  const { parse, resolvePaste } = mentions;
  const readMessage = useMemo(() => createReader(parse), [parse]);
  const standInRef = useContext(StandInContext);
  return (
    <RichMessageField
      className={field.className}
      aria-label={field.label}
      placeholder={field.placeholder}
      isDisabled={field.isDisabled}
      autoFocus={field.autoFocus}
      minRows={field.minRows}
      persistKey={field.draftKey}
      completionSource={mentions}
      triggers={triggers}
      completionBoundary={mentions.getListBoundary?.()}
      field={{
        readMessage,
        standInRef,
        canTrigger:
          parse === parseMentions && value.includes('`')
            ? (at) => canMentionAt(value, at)
            : undefined,
        resolvePaste: resolvePaste
          ? (text) =>
              resolvePaste(text)
                ?.map((segment) => segment.text)
                .join('')
          : undefined,
      }}
      value={readMessage(value)}
      onChange={(next) => field.onChange(next.text)}
    />
  );
}
