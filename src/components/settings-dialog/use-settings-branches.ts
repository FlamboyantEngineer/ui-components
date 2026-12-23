'use client';

import { useState } from 'react';
import type { Key } from '../../core/props.js';
import { collectBranchKeys, findSectionPath } from './settings-tree.js';
import type { SettingsSection } from './settings-types.js';

/**
 * Which branches of the settings tree are open: all but those the reader closed, so the branches of
 * sections that load later start open too. A page that becomes current, by the reader or the host,
 * opens the branches above it.
 */
export function useSettingsBranches<V extends object>(
  sections: readonly SettingsSection<V>[],
  pageKey: Key | undefined,
) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<Key>>(() => new Set());
  const branches = collectBranchKeys(sections);
  /** Opens the branches above the section `key`. */
  const reveal = (key: Key) => {
    const above = new Set(findSectionPath(sections, key).map((section) => section.id));
    above.delete(key);
    setCollapsed(new Set([...collapsed].filter((id) => !above.has(id))));
  };
  const [revealedKey, setRevealedKey] = useState(pageKey);
  if (pageKey !== revealedKey) {
    setRevealedKey(pageKey);
    if (pageKey !== undefined) reveal(pageKey);
  }
  return {
    expanded: new Set(branches.filter((key) => !collapsed.has(key))),
    setExpanded: (keys: ReadonlySet<Key>) =>
      setCollapsed(new Set(branches.filter((key) => !keys.has(key)))),
    reveal,
  };
}
