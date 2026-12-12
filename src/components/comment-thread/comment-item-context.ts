'use client';

import { createContext } from 'react';

/** A keyed comment tells its list when an open editor must stay visible. */
export const CommentItemContext = createContext<{ setEditing: (editing: boolean) => void } | null>(
  null,
);
