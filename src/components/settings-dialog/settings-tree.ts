import type { Key } from '../../core/props.js';
import type { SettingsSection } from './settings-types.js';

/** Whether a section shows a page of its own. */
function hasSettingsPage<V extends object>(section: SettingsSection<V>): boolean {
  return section.renderPage !== undefined || (section.settings?.length ?? 0) > 0;
}

/** The section itself when it has a page, else its first descendant that has one. */
export function findPageSection<V extends object>(
  section: SettingsSection<V>,
): SettingsSection<V> | undefined {
  if (hasSettingsPage(section)) return section;
  for (const child of section.children ?? []) {
    const found = findPageSection(child);
    if (found) return found;
  }
  return undefined;
}

/** The first section with a page, in tree order. */
export function findFirstPageSection<V extends object>(
  sections: readonly SettingsSection<V>[],
): SettingsSection<V> | undefined {
  for (const section of sections) {
    const found = findPageSection(section);
    if (found) return found;
  }
  return undefined;
}

/** The sections from the top level down to the one with `key`, or an empty list. */
export function findSectionPath<V extends object>(
  sections: readonly SettingsSection<V>[],
  key: Key,
): readonly SettingsSection<V>[] {
  for (const section of sections) {
    if (section.id === key) return [section];
    const below = findSectionPath(section.children ?? [], key);
    if (below.length > 0) return [section, ...below];
  }
  return [];
}

/** The section whose page opens for `key`: its own, else its first child's; none for no section. */
export function findOpenedPage<V extends object>(
  sections: readonly SettingsSection<V>[],
  key: Key,
): SettingsSection<V> | undefined {
  const section = findSectionPath(sections, key).at(-1);
  return section && findPageSection(section);
}

/** The keys of every section that has children. */
export function collectBranchKeys<V extends object>(
  sections: readonly SettingsSection<V>[],
): Key[] {
  return sections.flatMap((section) =>
    section.children?.length ? [section.id, ...collectBranchKeys(section.children)] : [],
  );
}

/** The tree cut down to the sections in `keep` and the branches above them. */
export function pruneSections<V extends object>(
  sections: readonly SettingsSection<V>[],
  keep: ReadonlySet<Key>,
): SettingsSection<V>[] {
  return sections.flatMap((section) => {
    const children = pruneSections(section.children ?? [], keep);
    if (!keep.has(section.id) && children.length === 0) return [];
    return [{ ...section, children }];
  });
}
