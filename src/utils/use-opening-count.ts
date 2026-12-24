'use client';

import { useState } from 'react';

/** How often `isOpen` has turned true after the first render: a new number for each opening. */
export function useOpeningCount(isOpen: boolean): number {
  const [opening, setOpening] = useState({ isOpen, count: 0 });
  if (opening.isOpen !== isOpen) setOpening({ isOpen, count: opening.count + (isOpen ? 1 : 0) });
  return opening.count;
}
