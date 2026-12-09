'use client';

import type { ReactElement } from 'react';
import { keyCollectionChildren } from '../../utils/key-collection-children.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { TextMatch } from '../text-match/text-match.js';
import {
  Menu,
  type MenuEntry,
  MenuItem,
  MenuPopover,
  type MenuProps,
  MenuSection,
  MenuSeparator,
  SubmenuTrigger,
} from './menu.js';

/** The menu's parts, keyed by their `id`: its `children`, or the parts drawn from its data entries. */
export function renderMenuChildren({
  children,
  items,
  highlightMatches,
}: Pick<MenuProps, 'children' | 'items' | 'highlightMatches'>) {
  if (children !== undefined && children !== null) return keyCollectionChildren(children);
  // Drawn entries carry their key already; cloning them again would defeat `drawnEntries`.
  return items ? renderMenuEntries(items, highlightMatches ?? false) : null;
}

/**
 * The element drawn for each entry object, by highlighting, so a menu that renders again, or gets a
 * new list holding the same entries (a narrowed or re-ranked one), hands React the same element for
 * each and React draws none of them again. Elements are plain descriptions, shared safely by menus.
 */
const drawnEntries = {
  plain: new WeakMap<MenuEntry, ReactElement>(),
  highlighted: new WeakMap<MenuEntry, ReactElement>(),
};

/** Draws the menu's data entries using the same public parts as its JSX children. */
function renderMenuEntries(entries: readonly MenuEntry[], highlight: boolean): ReactElement[] {
  const drawn = highlight ? drawnEntries.highlighted : drawnEntries.plain;
  return entries.map((entry) => {
    const kept = drawn.get(entry);
    if (kept) return kept;
    const element = renderEntry(entry, highlight);
    drawn.set(entry, element);
    return element;
  });
}

function renderEntry(entry: MenuEntry, highlight: boolean): ReactElement {
  if (entry.type === 'separator') return <MenuSeparator key={toKeyIdentity(entry.id)} />;
  if (entry.type === 'section') {
    const { type: _type, items, ...section } = entry;
    return (
      <MenuSection key={toKeyIdentity(entry.id)} {...section}>
        {renderMenuEntries(items, highlight)}
      </MenuSection>
    );
  }
  const { type: _type, label, items, renderContent, ...item } = entry;
  const element = (
    <MenuItem key={toKeyIdentity(entry.id)} textValue={label} {...item}>
      {renderContent ?? (highlight ? <TextMatch>{label}</TextMatch> : label)}
    </MenuItem>
  );
  if (!items?.length) return element;
  return (
    <SubmenuTrigger key={toKeyIdentity(entry.id)}>
      {element}
      <MenuPopover>
        <Menu>{renderMenuEntries(items, highlight)}</Menu>
      </MenuPopover>
    </SubmenuTrigger>
  );
}
