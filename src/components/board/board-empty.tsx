'use client';

import { type ReactNode, useCallback } from 'react';
import { useStrings } from '../../core/provider.js';
import { EmptyState } from '../empty-state/empty-state.js';
import { boardHooks as hooks } from './board-hooks.js';
import type { BoardCellAddress } from './board-moves.js';

/** What an empty cell says, for every cell or per cell. */
export type BoardEmptyState = ReactNode | ((cell: BoardCellAddress) => ReactNode);

/** Draws an empty cell's notice: the board's `emptyState`, else the provider's `noCards`. */
export function useBoardEmptyState(emptyState: BoardEmptyState, address: BoardCellAddress) {
  const strings = useStrings();
  return useCallback(
    () => (
      <EmptyState
        size="sm"
        description={
          typeof emptyState === 'function' ? emptyState(address) : (emptyState ?? strings.noCards)
        }
        className={hooks.slotClass('empty')}
      />
    ),
    [emptyState, address, strings.noCards],
  );
}
