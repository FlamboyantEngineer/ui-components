'use client';

import { useCallback, useContext } from 'react';
import {
  TooltipContext,
  TooltipTriggerStateContext,
  useSlottedContext,
} from '../../primitives/index.js';
import { useHintEscape } from './use-hint-escape.js';

/** Dismiss the hint before React Aria's global listener can consume its owner's Escape. */
export function TooltipEscape() {
  const state = useContext(TooltipTriggerStateContext);
  const ref = useSlottedContext(TooltipContext)?.triggerRef;
  const close = useCallback(() => state?.close(true), [state]);
  useHintEscape({ isOpen: state?.isOpen === true, close, ref });
  return null;
}
