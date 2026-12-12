'use client';

import { Fragment, useState } from 'react';
import { type AttachmentData, AttachmentList } from '../attachment/attachment.js';
import type { ChatComposerProps } from './chat-composer.js';
import { isUploadedFile, toUploadedFile } from './chat-uploads.js';

interface FileEdit {
  session: number;
  draftIds: ReadonlySet<string>;
  removed: readonly string[];
}

/**
 * Keep the draft's files out of a queued edit, just like its text. Removals of the queued
 * message's own files stay local until Save. Uploads started meanwhile belong to the host.
 */
export function useComposerAttachments(props: ChatComposerProps, isPending: boolean) {
  const { state, options } = props;
  const { attachments = [], onRemoveAttachment } = options;
  const { editing, session } = state;
  const [held, setHeld] = useState<FileEdit | null>(null);
  const locked = options.isDisabled || isPending;

  function renderFiles(
    files: readonly AttachmentData[],
    onRemove: ChatComposerProps['options']['onRemoveAttachment'],
  ) {
    if (!files.length) return undefined;
    return (
      <AttachmentList
        attachments={files}
        onRemove={locked ? undefined : onRemove}
        onRetry={locked ? undefined : options.onRetryAttachment}
        finalFocus={state.composerRef}
      />
    );
  }

  if (editing?.kind !== 'queued') {
    if (held) setHeld(null);
    if (editing) return { content: undefined, hasFile: false, queued: [] };
    return {
      content: attachments.length ? (
        <Fragment key={session}>{renderFiles(attachments, onRemoveAttachment)}</Fragment>
      ) : undefined,
      hasFile: attachments.some(isUploadedFile),
      queued: [],
    };
  }

  let edit = held;
  if (edit?.session !== session) {
    edit = { session, draftIds: new Set(attachments.map((file) => file.id)), removed: [] };
    setHeld(edit);
  }
  const { draftIds, removed } = edit;
  const original = options.queue?.find((entry) => entry.id === editing.id)?.attachments ?? [];
  const kept = original.filter((file) => !removed.includes(file.id));
  const uploads = attachments.filter(
    (file) => !draftIds.has(file.id) && !kept.some((item) => item.id === file.id),
  );
  const queued = [...kept, ...uploads.filter(isUploadedFile).map(toUploadedFile)];
  const remove = (id: string) => setHeld({ session, draftIds, removed: [...removed, id] });
  return {
    content:
      kept.length || uploads.length ? (
        <Fragment key={session}>
          {renderFiles(kept, remove)}
          {renderFiles(uploads, onRemoveAttachment)}
        </Fragment>
      ) : undefined,
    hasFile: queued.some(isUploadedFile),
    queued,
  };
}
