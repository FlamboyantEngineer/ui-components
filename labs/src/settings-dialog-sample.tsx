// Neutral sample settings for the Settings Dialog lab: sections, groups, a nested branch and a
// custom page, with the library's own controls.

import { Button } from '../../src/components/button/index.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/index.js';
import { SelectField } from '../../src/components/select-field/index.js';
import type {
  SettingRenderProps,
  SettingsSection,
} from '../../src/components/settings-dialog/index.js';
import { Switch } from '../../src/components/switch/index.js';
import {
  BellGlyph,
  ClockGlyph,
  LockGlyph,
  ThemeSystemGlyph,
  UsersGlyph,
  WrenchGlyph,
} from '../../src/core/glyphs.js';
import { CodeGlyph } from '../../src/core/text-glyphs.js';

export interface SampleValues {
  theme: string;
  density: string;
  reduceMotion: boolean;
  emailDigest: boolean;
  mentions: boolean;
  shareUsage: boolean;
  wrapLines: boolean;
  tabSize: string;
  autoFormat: string;
  reviewReminders: boolean;
}

export const sampleValues: SampleValues = {
  theme: 'system',
  density: 'default',
  reduceMotion: false,
  emailDigest: true,
  mentions: true,
  shareUsage: false,
  wrapLines: true,
  tabSize: '2',
  autoFormat: 'off',
  reviewReminders: false,
};

type BooleanKey = {
  [K in keyof SampleValues]: SampleValues[K] extends boolean ? K : never;
}[keyof SampleValues];
type TextKey = Exclude<keyof SampleValues, BooleanKey>;
type Render = (props: SettingRenderProps<SampleValues>) => React.ReactNode;

function toggle(key: BooleanKey): Render {
  return ({ setting, values, setValue }) => (
    <Switch
      aria-label={setting.label}
      isSelected={values[key]}
      onChange={(isSelected) => setValue(key, isSelected)}
    />
  );
}

function segments(key: TextKey, options: readonly string[]): Render {
  return ({ setting, values, setValue }) => (
    <SegmentedChoice
      aria-label={setting.label}
      sizing="content"
      options={options.map((option) => ({ id: option.toLowerCase(), label: option }))}
      value={values[key]}
      onChange={(value) => setValue(key, String(value))}
    />
  );
}

function select(key: TextKey, options: readonly string[]): Render {
  return ({ setting, values, setValue }) => (
    <SelectField
      label={setting.label}
      labelLayout="control-only"
      options={options.map((option) => ({ id: option.toLowerCase(), label: option }))}
      value={values[key]}
      onChange={(value) => setValue(key, String(value))}
    />
  );
}

function action(label: string): Render {
  return () => <Button size="sm">{label}</Button>;
}

export const sampleSections: readonly SettingsSection<SampleValues>[] = [
  {
    id: 'account',
    label: 'Account',
    icon: UsersGlyph,
    description: 'Your profile and sign-in.',
    settings: [
      {
        id: 'profile',
        label: 'Profile',
        description: 'Name, photo and email.',
        render: action('Edit profile'),
      },
      {
        id: 'sign-ins',
        label: 'Sign-ins',
        keywords: ['password', 'devices'],
        render: action('Manage'),
      },
    ],
  },
  {
    id: 'usage',
    label: 'Usage',
    icon: ClockGlyph,
    settings: [
      {
        id: 'shareUsage',
        label: 'Share usage data',
        description: 'Helps improve the product. No content is shared.',
        keywords: ['telemetry', 'analytics'],
        render: toggle('shareUsage'),
      },
    ],
  },
  {
    id: 'appearance',
    label: 'Appearance',
    icon: ThemeSystemGlyph,
    category: 'Workspace',
    settings: [
      {
        id: 'theme',
        label: 'Theme',
        keywords: ['dark', 'light'],
        render: segments('theme', ['Light', 'Dark', 'System']),
      },
      {
        id: 'density',
        label: 'Density',
        render: select('density', ['Compact', 'Default', 'Comfortable']),
      },
      {
        id: 'reduceMotion',
        label: 'Reduce motion',
        description: 'Turns off animations and transitions.',
        keywords: ['animation', 'accessibility'],
        group: 'Accessibility',
        render: toggle('reduceMotion'),
      },
    ],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: BellGlyph,
    category: 'Workspace',
    settings: [
      {
        id: 'emailDigest',
        label: 'Daily email digest',
        keywords: ['mail'],
        render: toggle('emailDigest'),
      },
      { id: 'mentions', label: 'Notify me of mentions', render: toggle('mentions') },
    ],
  },
  {
    id: 'privacy',
    label: 'Privacy',
    icon: LockGlyph,
    category: 'Workspace',
    renderPage: ({ renderSetting }) => (
      <>
        <p>Data you share stays in your workspace. Export or delete it at any time.</p>
        {renderSetting('export')}
      </>
    ),
    settings: [
      {
        id: 'export',
        label: 'Export your data',
        keywords: ['download', 'archive'],
        render: action('Export'),
      },
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    icon: WrenchGlyph,
    category: 'Advanced',
    children: [
      {
        id: 'editor',
        label: 'Editor',
        icon: CodeGlyph,
        settings: [
          { id: 'wrapLines', label: 'Wrap long lines', render: toggle('wrapLines') },
          {
            id: 'tabSize',
            label: 'Tab size',
            keywords: ['indent', 'spaces'],
            render: segments('tabSize', ['2', '4', '8']),
          },
          {
            id: 'autoFormat',
            label: 'Format on save',
            description: 'Formats each file before it is written.',
            group: 'Saving',
            render: select('autoFormat', ['Off', 'Changed lines', 'Whole file']),
          },
        ],
      },
      {
        id: 'reviews',
        label: 'Reviews',
        settings: [
          {
            id: 'reviewReminders',
            label: 'Remind me of open reviews',
            description: 'A reminder each morning while reviews wait for you.',
            render: toggle('reviewReminders'),
          },
        ],
      },
    ],
  },
];
