'use client';

// The hint of a picker option that names one: shown beside its row while the row is hovered, after
// the tooltip delay, or at once while it has keyboard focus.

import { type ReactNode, type RefObject, useEffect, useState } from 'react';
import type { SelectableState } from '../../core/props.js';
import { AnchoredTooltip, useManualTooltipState } from '../tooltip/tooltip.js';

/** How a row asks for its hint: at once for keyboard focus, after the delay for a pointer. */
function toRequest(state: SelectableState): 'focus' | 'hover' | null {
  if (state.isFocusVisible) return 'focus';
  return state.isHovered ? 'hover' : null;
}

/** An option row's hint, positioned against the row and describing it while open. */
export function PickerOptionTooltip({
  rowRef,
  content,
  state,
}: {
  /** The option's row. */
  rowRef: RefObject<Element | null>;
  content: ReactNode;
  state: SelectableState;
}) {
  const { isOpen, open, close } = useManualTooltipState();
  const request = toRequest(state);
  const [anchor, setAnchor] = useState<Element | null>(null);
  useEffect(() => {
    if (request !== null) setAnchor(rowRef.current);
    if (request === 'focus') open(true);
    else if (request === 'hover') open();
    else close();
  }, [request, open, close, rowRef]);
  return <AnchoredTooltip isOpen={isOpen} anchor={anchor} content={content} placement="end" />;
}
