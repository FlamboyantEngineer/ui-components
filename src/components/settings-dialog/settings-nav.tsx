'use client';

import type { Ref } from 'react';
import type { Key } from '../../core/props.js';
import { Tree, type TreeHandle } from '../tree/tree.js';
import { settingsViewHooks as hooks } from './settings-hooks.js';
import type { SettingsSection } from './settings-types.js';

interface SettingsNavProps<V extends object> {
  /** The view's own name: the landmark and the tree share it. */
  label: string | undefined;
  labelledBy: string | undefined;
  sections: readonly SettingsSection<V>[];
  currentKey: Key | undefined;
  expandedKeys: ReadonlySet<Key>;
  onExpandedChange: ((keys: Set<Key>) => void) | undefined;
  onAction: (key: Key) => void;
  handleRef: Ref<TreeHandle>;
  navRef: Ref<HTMLElement>;
}

const getLabel = <V extends object>(section: SettingsSection<V>) => section.label;
const getIcon = <V extends object>(section: SettingsSection<V>) => section.icon;
const getCategory = <V extends object>(section: SettingsSection<V>) =>
  section.category === undefined
    ? undefined
    : { id: `category:${section.category}`, label: section.category };

/**
 * The tree of sections in a navigation landmark; activating a row opens its page. A query nothing
 * matches leaves no tree.
 */
export function SettingsNav<V extends object>({
  label,
  labelledBy,
  sections,
  currentKey,
  expandedKeys,
  onExpandedChange,
  onAction,
  handleRef,
  navRef,
}: SettingsNavProps<V>) {
  const hasCategories = sections.some((section) => section.category !== undefined);
  return (
    <nav ref={navRef} {...hooks.slot('nav')} aria-label={label} aria-labelledby={labelledBy}>
      {sections.length === 0 ? null : (
        <Tree
          className={hooks.slotClass('tree')}
          aria-label={label}
          aria-labelledby={labelledBy}
          items={sections}
          getTextValue={getLabel}
          getIcon={getIcon}
          getSection={hasCategories ? getCategory : undefined}
          currentKey={currentKey ?? null}
          expandedKeys={expandedKeys}
          onExpandedChange={onExpandedChange}
          // Without a change to report, Expand all and Collapse all could do nothing.
          expansionMenu={onExpandedChange !== undefined}
          onAction={onAction}
          handleRef={handleRef}
        />
      )}
    </nav>
  );
}
