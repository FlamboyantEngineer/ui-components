'use client';

import type { ReactNode } from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings, fieldStrings, viewStrings } from '../../core/strings/index.js';
import { StatusRegion } from '../../utils/status-region.js';
import { Button } from '../button/button.js';
import { EmptyState } from '../empty-state/empty-state.js';
import { PropertyGroup, PropertyScope } from '../property-panel/property-panel.js';
import { settingsViewHooks as hooks } from './settings-hooks.js';
import { SettingRow, type SettingsRowContext } from './settings-page.js';
import type { SettingsResultGroup } from './settings-search.js';

interface SettingsResultsProps<V extends object> {
  query: string;
  groups: readonly SettingsResultGroup<V>[];
  context: SettingsRowContext<V>;
  emptyState: ReactNode;
  onClear: () => void;
}

/** Every matching setting, with its live control, under its section path and group. */
export function SettingsResults<V extends object>({
  query,
  groups,
  context,
  emptyState,
  onClear,
}: SettingsResultsProps<V>) {
  const strings = useText(viewStrings);
  const field = useText(fieldStrings);
  const content = useText(contentStrings);
  const separator = ` ${strings.settingsPathSeparator} `;
  const hasNoMatch = groups.length === 0;
  return (
    <>
      <StatusRegion>
        {hasNoMatch ? (
          <div {...hooks.slot('empty')}>
            {emptyState ?? (
              <EmptyState
                size="sm"
                description={strings.noSettingsMatch(query.trim())}
                actions={
                  <Button variant="ghost" size="xs" onPress={onClear}>
                    {field.clearSearch}
                  </Button>
                }
              />
            )}
          </div>
        ) : null}
      </StatusRegion>
      {hasNoMatch ? null : (
        <div {...hooks.slot('results')} role="group" aria-label={content.searchResults}>
          <PropertyScope query={query}>
            {groups.map((group) => {
              const title = group.heading.join(separator);
              return (
                <PropertyGroup key={`${String(group.section.id)}:${title}`} title={title}>
                  {group.settings.map((setting) => (
                    <SettingRow key={setting.id} setting={setting} context={context} />
                  ))}
                </PropertyGroup>
              );
            })}
          </PropertyScope>
        </div>
      )}
    </>
  );
}
