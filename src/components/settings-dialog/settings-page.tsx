'use client';

import type { ReactNode, Ref } from 'react';
import { InlineError } from '../inline-error/inline-error.js';
import { PropertyGroup, PropertyRow } from '../property-panel/property-panel.js';
import { settingsViewHooks as hooks } from './settings-hooks.js';
import { getSettingWords, groupPageSettings } from './settings-search.js';
import type { SettingsItem, SettingsSection, SettingsSetValue } from './settings-types.js';

/** The values and the writer every setting row draws its control with. */
export interface SettingsRowContext<V extends object> {
  values: V;
  setValue: SettingsSetValue<V>;
  /** Makes the id a setting's label points to. */
  getControlId: (setting: SettingsItem<V>) => string;
}

interface SettingsPageProps<V extends object> extends SettingsRowContext<V> {
  section: SettingsSection<V>;
  /** Receives the heading, which takes focus when the page replaces the tree. */
  titleRef: Ref<HTMLHeadingElement>;
  /** The page header's leading content: the Back button of a narrow view. */
  back: ReactNode;
  /** Why a Save was refused, when it names this page's section. */
  refusal: string | undefined;
}

/** One setting as a property row: its label and description beside the host's control. */
export function SettingRow<V extends object>({
  setting,
  context,
}: {
  setting: SettingsItem<V>;
  context: SettingsRowContext<V>;
}) {
  const id = context.getControlId(setting);
  return (
    <PropertyRow
      data-setting={setting.id}
      label={setting.label}
      description={setting.description}
      keywords={getSettingWords(setting)}
      wide={setting.wide}
      htmlFor={id}
    >
      {setting.render({ setting, id, values: context.values, setValue: context.setValue })}
    </PropertyRow>
  );
}

/** The default rows of a page: ungrouped settings, then one property group per group name. */
function DefaultRows<V extends object>({
  section,
  context,
}: {
  section: SettingsSection<V>;
  context: SettingsRowContext<V>;
}) {
  return groupPageSettings(section.settings ?? []).map(({ name, settings }) => {
    const rows = settings.map((setting) => (
      <SettingRow key={setting.id} setting={setting} context={context} />
    ));
    return name === '' ? (
      rows
    ) : (
      <PropertyGroup key={name} title={name}>
        {rows}
      </PropertyGroup>
    );
  });
}

/** A section's page: its header, then its default rows or the host's own layout. */
export function SettingsPage<V extends object>({
  section,
  titleRef,
  back,
  refusal,
  values,
  setValue,
  getControlId,
}: SettingsPageProps<V>) {
  const context = { values, setValue, getControlId };
  const renderSetting = (id: string) => {
    const setting = section.settings?.find((candidate) => candidate.id === id);
    return setting ? <SettingRow key={id} setting={setting} context={context} /> : null;
  };
  return (
    <>
      <div {...hooks.slot('page-header')}>
        {back}
        <h2 ref={titleRef} tabIndex={-1} {...hooks.slot('page-title')}>
          {section.label}
        </h2>
        {section.description ? (
          <p {...hooks.slot('page-description')}>{section.description}</p>
        ) : null}
      </div>
      {refusal === undefined ? null : (
        <InlineError className={hooks.slotClass('page-error')}>{refusal}</InlineError>
      )}
      <div {...hooks.slot('page-body')}>
        {section.renderPage ? (
          section.renderPage({ section, values, setValue, renderSetting })
        ) : (
          <DefaultRows section={section} context={context} />
        )}
      </div>
    </>
  );
}
