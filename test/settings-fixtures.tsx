// Settings sections for the Settings Dialog tests: plain checkboxes and text boxes keep the tests
// on the view's own behaviour.

import type {
  SettingRenderProps,
  SettingsSection,
} from '../src/components/settings-dialog/index.js';

export interface TestValues {
  wifi: boolean;
  bluetooth: boolean;
  name: string;
  motion: boolean;
}

export const testValues: TestValues = { wifi: true, bluetooth: false, name: 'Desk', motion: false };

type BooleanKey = 'wifi' | 'bluetooth' | 'motion';

function checkbox(key: BooleanKey) {
  return ({ id, values, setValue }: SettingRenderProps<TestValues>) => (
    <input
      id={id}
      type="checkbox"
      checked={values[key]}
      onChange={(event) => setValue(key, event.currentTarget.checked)}
    />
  );
}

export const testSections: readonly SettingsSection<TestValues>[] = [
  {
    id: 'network',
    label: 'Network',
    description: 'How the device connects.',
    settings: [
      { id: 'wifi', label: 'Wireless', keywords: ['wifi'], render: checkbox('wifi') },
      {
        id: 'bluetooth',
        label: 'Bluetooth',
        description: 'Nearby accessories.',
        group: 'Radios',
        render: checkbox('bluetooth'),
      },
    ],
  },
  {
    id: 'display',
    label: 'Display',
    category: 'Device',
    children: [
      {
        id: 'motion',
        label: 'Motion',
        settings: [
          {
            id: 'motion',
            label: 'Reduce motion',
            description: 'Turns off animations.',
            render: checkbox('motion'),
          },
        ],
      },
    ],
  },
  {
    id: 'about',
    label: 'About',
    category: 'Device',
    settings: [
      {
        id: 'name',
        label: 'Device name',
        wide: true,
        render: ({ id, values, setValue }) => (
          <input
            id={id}
            value={values.name}
            onChange={(event) => setValue('name', event.currentTarget.value)}
          />
        ),
      },
    ],
    renderPage: ({ renderSetting }) => (
      <div>
        <p>Model and serial number.</p>
        {renderSetting('name')}
        {renderSetting('missing')}
      </div>
    ),
  },
];
