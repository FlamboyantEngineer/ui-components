'use client';

// The chat controller's approval level (UIC-CHAT-12.12).

import { useCallback, useMemo } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { useLatest } from '../../utils/use-latest.js';
import { findApprovalLevel } from './chat-approval-picker.js';
import type { ChatControllerOptions } from './chat-controller.js';

/**
 * The approval level in force, controlled or the reader's choice, and the picker that changes it:
 * a listed level only, so an unlisted id changes nothing.
 */
export function useApprovalLevel(options: ChatControllerOptions) {
  const { approvalLevels: levels } = options;
  const [chosen, setChosen] = useControllableState(
    options.approvalLevel,
    undefined,
    (next) => next !== undefined && options.onApprovalLevelChange?.(next),
  );
  const level = levels ? findApprovalLevel(levels, chosen) : undefined;
  const latest = useLatest({ levels, setChosen });
  const choose = useCallback(
    (id: string) => {
      const current = latest.current;
      if (current.levels?.some((entry) => entry.id === id)) current.setChosen(id);
    },
    [latest],
  );
  const picker = useMemo(
    () => (levels && level ? { levels, level: level.id, onLevelChange: choose } : undefined),
    [levels, level, choose],
  );
  return { level, choose, picker };
}
