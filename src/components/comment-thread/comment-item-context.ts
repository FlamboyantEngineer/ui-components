'use client';

import { createContext } from 'react';

/** A row stays in the visible window while an editor, confirmation or mutation needs it. */
export const CommentItemContext = createContext<{
  setBusy: (active: boolean) => void;
  isCollapsed: boolean;
} | null>(null);
