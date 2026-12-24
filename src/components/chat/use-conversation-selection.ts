'use client';

import { useState } from 'react';
import { useControlledHandover } from '../../core/controllable-state.js';
import type { Selection } from '../../core/props.js';
import { readSingleKey } from '../../utils/read-single-key.js';
import type { ChatListProps } from './chat-list.js';

/** The one selected conversation, held by the caller (`selectedKey`) or by the list. */
export function useConversationSelection(
  selectedKey: ChatListProps['selectedKey'],
  onSelectionChange: ChatListProps['onSelectionChange'],
) {
  const [ownSelection, setOwnSelection] = useState<string | null>(null);
  useControlledHandover(selectedKey, setOwnSelection);
  const selected = selectedKey === undefined ? ownSelection : selectedKey;
  return {
    selectedKeys: selected === null ? [] : [selected],
    select: (keys: Selection) => {
      const key = readSingleKey(keys);
      if (key === undefined) return;
      setOwnSelection(String(key));
      onSelectionChange?.(String(key));
    },
  };
}
