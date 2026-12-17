import type { Key } from '../../core/props.js';
import { splitMatchTerms, textMatchesTerms } from '../text-match/match-ranges.js';
import type { SettingsItem, SettingsSection } from './settings-types.js';

/** The matches of one section and group, under a heading of the section's path and the group. */
export interface SettingsResultGroup<V extends object> {
  section: SettingsSection<V>;
  /** The labels from the top-level section down, then the group's name when it has one. */
  heading: readonly string[];
  settings: readonly SettingsItem<V>[];
}

/** What a query found: the groups in tree order and the keys of the sections that hold them. */
interface SettingsSearch<V extends object> {
  groups: readonly SettingsResultGroup<V>[];
  sectionKeys: ReadonlySet<Key>;
}

/** The words a setting is found by, also used as its row's keywords so marks follow the match. */
export function getSettingWords<V extends object>(setting: SettingsItem<V>): string[] {
  return [setting.description ?? '', ...(setting.keywords ?? [])].filter((word) => word !== '');
}

function groupSettings<V extends object>(
  settings: readonly SettingsItem<V>[],
): Map<string, SettingsItem<V>[]> {
  const groups = new Map<string, SettingsItem<V>[]>([['', []]]);
  for (const setting of settings) {
    const name = setting.group ?? '';
    const list = groups.get(name) ?? [];
    list.push(setting);
    groups.set(name, list);
  }
  return groups;
}

/** Gathers a page's settings by group, the ungrouped ones first, each group in first-seen order. */
export function groupPageSettings<V extends object>(
  settings: readonly SettingsItem<V>[],
): { name: string; settings: SettingsItem<V>[] }[] {
  return [...groupSettings(settings)].flatMap(([name, list]) =>
    list.length > 0 ? [{ name, settings: list }] : [],
  );
}

interface SearchPass<V extends object> {
  terms: readonly string[];
  found: SettingsResultGroup<V>[];
}

function searchSection<V extends object>(
  section: SettingsSection<V>,
  parents: readonly string[],
  { terms, found }: SearchPass<V>,
): void {
  const path = [...parents, section.label];
  for (const { name, settings } of groupPageSettings(section.settings ?? [])) {
    const heading = name === '' ? path : [...path, name];
    const matches = settings.filter((setting) =>
      textMatchesTerms([...heading, setting.label, ...getSettingWords(setting)].join(' '), terms),
    );
    if (matches.length > 0) found.push({ section, heading, settings: matches });
  }
  for (const child of section.children ?? []) searchSection(child, path, { terms, found });
}

/**
 * Finds the settings whose section path, group, label, description and keywords hold every term
 * of the query. A blank query finds nothing.
 */
export function searchSettings<V extends object>(
  sections: readonly SettingsSection<V>[],
  query: string,
): SettingsSearch<V> {
  const terms = splitMatchTerms(query);
  const groups: SettingsResultGroup<V>[] = [];
  if (terms.length > 0) {
    for (const section of sections) searchSection(section, [], { terms, found: groups });
  }
  return { groups, sectionKeys: new Set(groups.map((group) => group.section.id)) };
}
