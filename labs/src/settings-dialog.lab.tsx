import { useState } from 'react';
import { Button } from '../../src/components/button/index.js';
import {
  createSettingsError,
  SettingsDialog,
  type SettingsDialogProps,
  SettingsView,
} from '../../src/components/settings-dialog/index.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { LabOutput } from './lab-output.js';
import { sampleSections, type SampleValues, sampleValues } from './settings-dialog-sample.js';

const states = ['page', 'nested', 'custom', 'results', 'no-results'] as const;
const widths = { narrow: 340, wide: 720 } as const;

const stateProps: Record<
  (typeof states)[number],
  { defaultCurrentKey?: string; defaultQuery?: string }
> = {
  page: { defaultCurrentKey: 'appearance' },
  nested: { defaultCurrentKey: 'editor' },
  custom: { defaultCurrentKey: 'privacy' },
  results: { defaultQuery: 'motion' },
  'no-results': { defaultQuery: 'quince' },
};

function describeValues(values: SampleValues): string {
  return Object.entries(values)
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(' ');
}

function ViewCase({
  state,
  width,
}: {
  state: (typeof states)[number];
  width: keyof typeof widths;
}) {
  const [values, setValues] = useState(sampleValues);
  return (
    <div style={{ width: widths[width], height: 420, display: 'flex', border: '1px solid' }}>
      <SettingsView
        aria-label={`Settings, ${state}, ${width}`}
        sections={sampleSections}
        values={values}
        onValuesChange={setValues}
        {...stateProps[state]}
      />
    </div>
  );
}

function DialogCase({
  applyMode,
}: {
  applyMode: NonNullable<SettingsDialogProps<SampleValues>['applyMode']>;
}) {
  const [isOpen, setOpen] = useState(false);
  const [values, setValues] = useState(sampleValues);
  const [saves, setSaves] = useState(0);
  return (
    <div data-lab-case={`dialog-${applyMode}`}>
      <Button onPress={() => setOpen(true)}>
        {applyMode === 'save' ? 'Open settings (save mode)' : 'Open settings'}
      </Button>
      <SettingsDialog
        isOpen={isOpen}
        onOpenChange={setOpen}
        applyMode={applyMode}
        sections={sampleSections}
        values={values}
        onValuesChange={setValues}
        onSave={(next) => {
          if (next.mentions && !next.emailDigest)
            throw createSettingsError(
              'notifications',
              'Mentions are sent in the email digest. Turn the digest on first.',
            );
          setValues(next);
          setSaves((count) => count + 1);
        }}
      />
      <LabOutput name={`values-${applyMode}`}>{describeValues(values)}</LabOutput>
      {applyMode === 'save' ? <LabOutput name="saves">{saves}</LabOutput> : null}
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Dialog"
      description="Changes apply at once; the close button and Escape close the dialog."
    >
      <DialogCase applyMode="immediate" />
    </LabSection>
    <LabSection
      title="Save mode"
      description="Controls edit a draft. Save hands it to the host, which refuses mentions without the email digest on the Notifications page; closing with changes asks first."
    >
      <DialogCase applyMode="save" />
    </LabSection>
    <LabSection
      title="View states"
      description="A page, a nested section, a custom page, search results and a query with no match, narrow and wide."
    >
      <StateMatrix
        axes={{ state: states, width: ['narrow', 'wide'] }}
        render={({ state, width }) => <ViewCase state={state} width={width} />}
      />
    </LabSection>
  </>,
);
