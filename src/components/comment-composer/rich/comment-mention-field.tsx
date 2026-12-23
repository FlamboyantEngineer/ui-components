'use client';

// The comment composer's text box with mentions, on the rich composer's editor and its trigger
// completions (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-2).

import { useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { useText } from '../../../core/provider.js';
import type { TextOfModules } from '../../../core/strings.js';
import { commonStrings, contentStrings } from '../../../core/strings/index.js';
import { attachPastedFiles } from '../../../utils/use-file-drop.js';
import { Avatar } from '../../avatar/avatar.js';
import type { MessageComposerMessage } from '../../message-composer/composer-message.js';
import {
  type ComposerImageView,
  rewriteImages,
} from '../../message-composer/rich/composer-images.js';
import type { RichEditorHandle } from '../../message-composer/rich/rich-editor.js';
import {
  type MessageComposerTrigger,
  RichMessageField,
} from '../../message-composer/rich/rich-message-composer.js';
import { subscribeImageUploads } from '../comment-image-uploads.js';
import {
  type CommentImages,
  type CommentSegment,
  holdsPendingImage,
  splitCommentImages,
} from '../comment-images.js';
import {
  canMentionAt,
  type CommentImageInsert,
  type CommentMentionFieldProps,
  type CommentMentions,
  type MentionCandidate,
  parseMentions,
  toMentionKey,
} from '../comment-mentions.js';
import { StandInContext } from '../deferred-mentions.js';
import { CommentImageEdit } from './comment-image-edit.js';
import { sortImageFiles, toPills, toStoredPill } from './comment-image-insert.js';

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

/**
 * The draft as the editor holds it: its text, with each mention and image a token over its raw
 * text.
 */
function toMessage(text: string, segments: readonly CommentSegment[]): MessageComposerMessage {
  const message: MessageComposerMessage = { text, tokens: [] };
  let at = 0;
  for (const segment of segments) {
    const start = text.indexOf(segment.text, at);
    if (start < 0) break;
    at = start + segment.text.length;
    if (segment.kind === 'image') {
      message.tokens.push({
        start,
        end: at,
        kind: 'image',
        id: segment.source,
        label: segment.alt,
      });
    } else if (segment.kind === 'mention') {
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

/** The draft's runs: its mentions when it takes them, and its images when it takes them. */
function readSegments(
  text: string,
  mentions: CommentMentions | undefined,
  images: CommentImages | undefined,
): CommentSegment[] {
  const segments = mentions ? mentions.parse(text) : [{ kind: 'text' as const, text }];
  return images ? splitCommentImages(segments) : [...segments];
}

/** A local edit and the subsequent controlled render share one parse of the same draft. */
function createReader(mentions: CommentMentions | undefined, images: CommentImages | undefined) {
  let last: MessageComposerMessage | undefined;
  return (text: string) => {
    if (last?.text !== text) last = toMessage(text, readSegments(text, mentions, images));
    return last;
  };
}

/**
 * The field's ways to take images: the files a paste or a drop carries, and the composer's add
 * image button, through `imageInsertRef`. Files of other types, or too large, are refused.
 */
function useImageIntake(field: CommentMentionFieldProps, images: CommentImages | undefined) {
  const editorRef = useRef<RichEditorHandle | null>(null);
  const { imageInsertRef, onImagesRefused } = field;
  const take = useCallback(
    (files: readonly File[]) => {
      if (!images) return [];
      const { taken, refused } = sortImageFiles(images, files);
      if (refused.length > 0) onImagesRefused?.(refused);
      return taken.map((file): CommentImageInsert => ({ file }));
    },
    [images, onImagesRefused],
  );
  const onReady = useCallback(() => {
    if (!imageInsertRef) return () => undefined;
    imageInsertRef.current = images
      ? (inserts) => {
          const files = inserts.flatMap((insert) => ('file' in insert ? [insert.file] : []));
          const kept = new Set(
            take(files).map((insert) => ('file' in insert ? insert.file : null)),
          );
          const accepted = inserts.filter((insert) => !('file' in insert) || kept.has(insert.file));
          if (accepted.length > 0) editorRef.current?.addImages(toPills(images, accepted));
        }
      : null;
    return () => {
      imageInsertRef.current = null;
    };
  }, [imageInsertRef, images, take]);
  const holdsUpload = images !== undefined && holdsPendingImage(field.value);
  useEffect(() => {
    if (!holdsUpload) return undefined;
    const settle = () => editorRef.current?.withView((view) => rewriteImages(view, toStoredPill));
    // An image stored before it came into the text, as one Undo brings back, settles once this
    // effect has run: the editor does not take an edit during React's own commit.
    queueMicrotask(settle);
    return subscribeImageUploads(settle);
  }, [holdsUpload, field.value]);
  const pasteFiles = useCallback(
    (event: ClipboardEvent) =>
      attachPastedFiles(event, (files) => {
        const inserts = take(files);
        if (images && inserts.length > 0) editorRef.current?.addImages(toPills(images, inserts));
      }),
    [images, take],
  );
  const dropFiles = useCallback(
    (files: readonly File[], pos: number) => {
      const inserts = take(files);
      if (!images || inserts.length === 0) return files.length > 0;
      editorRef.current?.addImages(toPills(images, inserts), pos);
      return true;
    },
    [images, take],
  );
  return images ? { editorRef, onReady, pasteFiles, dropFiles } : { editorRef };
}

/**
 * The text box with mentions, images or both, as `createCommentMentions` and
 * `createCommentImages` draw it.
 */
export function CommentMentionField({
  field,
  mentions,
  images,
}: {
  field: CommentMentionFieldProps;
  mentions: CommentMentions | undefined;
  images: CommentImages | undefined;
}) {
  const strings = useText(commonStrings, contentStrings);
  const triggers = useMemo(
    () => (mentions ? [toMentionTrigger(mentions, strings)] : undefined),
    [mentions, strings],
  );
  const { value } = field;
  const parse = mentions?.parse;
  const resolvePaste = mentions?.resolvePaste;
  const readMessage = useMemo(() => createReader(mentions, images), [mentions, images]);
  const standInRef = useContext(StandInContext);
  const intake = useImageIntake(field, images);
  const isEditable = !field.isDisabled;
  const renderImage = useMemo(
    () =>
      images
        ? (image: ComposerImageView) => (
            <CommentImageEdit image={image} images={images} isEditable={isEditable} />
          )
        : undefined,
    [images, isEditable],
  );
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
      completionBoundary={mentions?.getListBoundary?.()}
      editorRef={intake.editorRef}
      renderImage={renderImage}
      field={{
        readMessage,
        standInRef,
        onReady: intake.onReady,
        pasteFiles: intake.pasteFiles,
        dropFiles: intake.dropFiles,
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
