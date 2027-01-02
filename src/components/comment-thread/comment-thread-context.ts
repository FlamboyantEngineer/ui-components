'use client';

import { createContext, useMemo } from 'react';
import { useStableArray } from '../../utils/use-stable-array.js';
import type { CommentImages } from '../comment-composer/comment-images.js';
import type { CommentMentions } from '../comment-composer/comment-mentions.js';

/** What a thread tells the comments inside it. */
interface CommentThreadContextValue {
  /** The thread refuses changes, so its comments offer no actions. */
  isReadOnly: boolean;
  /** The thread's mentions, for its comments' editors and bodies. */
  mentions?: CommentMentions | undefined;
  /** The thread's images, for its comments' editors and bodies. */
  images?: CommentImages | undefined;
  /** Whether Delete asks for confirmation before calling `onDelete`. */
  confirmsDelete: boolean;
  /** Web addresses written as plain text become links in its comments' Markdown. */
  webLinks?: boolean | undefined;
  /** Links of the host's own schemes kept in its comments' Markdown. */
  linkSchemes?: readonly string[] | undefined;
}

/** No schemes beside the default ones. */
const noSchemes: readonly string[] = [];

export const CommentThreadContext = createContext<CommentThreadContextValue>({
  isReadOnly: false,
  confirmsDelete: true,
});

/** What the thread tells its comments; Delete confirms unless the thread says otherwise. */
export function useThreadContext({
  isReadOnly,
  mentions,
  images,
  confirmsDelete = true,
  webLinks,
  linkSchemes,
}: {
  isReadOnly: boolean;
  mentions?: CommentMentions | undefined;
  images?: CommentImages | undefined;
  confirmsDelete?: boolean | undefined;
  webLinks?: boolean | undefined;
  linkSchemes?: readonly string[] | undefined;
}) {
  const schemes = useStableArray(linkSchemes ?? noSchemes);
  const hostSchemes = linkSchemes === undefined ? undefined : schemes;
  return useMemo(
    () => ({ isReadOnly, mentions, confirmsDelete, images, webLinks, linkSchemes: hostSchemes }),
    [isReadOnly, mentions, confirmsDelete, images, webLinks, hostSchemes],
  );
}
