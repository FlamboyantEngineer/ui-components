import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { FieldMenus } from '../../src/components/field/menus/index.js';
import { NumberField } from '../../src/components/number-field/number-field.js';
import { UiProvider } from '../../src/core/provider.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import {
  fieldLayouts,
  type FieldStateName,
  fieldStates,
  useLabFieldState,
} from './field-states.js';
import { LabOutput } from './lab-output.js';
import {
  NumberFieldDisplays,
  NumberFieldUnitsSection,
  NumberFieldUnitTypeSection,
} from './number-field-displays.js';
import { NumberFieldExactSections } from './number-field-exact.js';
import { NumberFieldPresetsSection } from './number-field-presets.js';
import { NumberFieldSliderSections } from './number-field-slider.js';
import { Radices } from './number-radices.js';

const steppers = ['hidden', 'shown'] as const;

function Sample({
  state,
  layout,
  showStepper,
}: {
  state: FieldStateName;
  layout: (typeof fieldLayouts)[number];
  showStepper: boolean;
}) {
  const props = useLabFieldState<number | null>(state, {
    value: 4,
    edited: 6,
    invalid: 13,
    warning: 9,
    empty: null,
  });
  return <NumberField label="Weight" labelLayout={layout} showStepper={showStepper} {...props} />;
}

function Commit() {
  const [committed, setCommitted] = useState<number | null>(2.5);
  return (
    <>
      <NumberField
        label="Weight"
        description="0 to 10 in steps of 0.5. Out-of-range values are clamped and snapped."
        defaultValue={2.5}
        minValue={0}
        maxValue={10}
        step={0.5}
        onCommit={setCommitted}
        showRestoreButton
        data-lab-field="snap"
      />
      <NumberField
        label="Length"
        description="1 to 10 in steps of 0.5. Out-of-range values are reported."
        commitBehavior="validate"
        defaultValue={2}
        minValue={1}
        maxValue={10}
        step={0.5}
        onCommit={setCommitted}
        data-lab-field="validate"
      />
      <NumberField
        label="External amount"
        description="The external value stays visible with its error; blur or Enter snaps it to the allowed range."
        defaultValue={12}
        minValue={0}
        maxValue={10}
        data-lab-field="external"
      />
      <LabOutput name="Committed">{committed === null ? 'empty' : committed}</LabOutput>
    </>
  );
}

function Formats() {
  return (
    <>
      <NumberField
        label="Price"
        defaultValue={1234.5}
        formatOptions={{ style: 'currency', currency: 'EUR' }}
        data-lab-field="currency"
      />
      <NumberField
        label="Share"
        defaultValue={0.25}
        formatOptions={{ style: 'percent' }}
        data-lab-field="percent"
      />
      <NumberField
        label="Tip"
        placeholder="No tip"
        enterKeyHint="next"
        formatOptions={{ style: 'percent' }}
        data-lab-field="placeholder"
      />
      <UiProvider locale="de-DE">
        <NumberField
          label="Distance"
          showStepper
          defaultValue={1234.5}
          formatOptions={{ style: 'unit', unit: 'kilometer', maximumFractionDigits: 1 }}
          data-lab-field="german"
        />
      </UiProvider>
      <UiProvider locale="fr-FR">
        <NumberField
          label="Hauteur"
          defaultValue={1.5}
          formatOptions={{ maximumFractionDigits: 3 }}
          endAdornment="m"
          data-lab-field="french"
        />
      </UiProvider>
      <UiProvider locale="ar-EG">
        <NumberField
          label="المبلغ"
          description="Type 1234.5 with Latin digits or ١٢٣٤.٥ with Arabic ones: both read as 1234.5."
          defaultValue={12.5}
          data-lab-field="arabic"
        />
      </UiProvider>
    </>
  );
}

/** A plain field that takes negative numbers, for the characters people type as a minus. */
function SignedNumber() {
  const [committed, setCommitted] = useState<number | null>(null);
  return (
    <>
      <NumberField
        label="Elevation"
        description="Type or paste –5 with an en dash, or －5 with the full-width minus of an East Asian keyboard: both read as minus five."
        defaultValue={10}
        onCommit={setCommitted}
        data-lab-field="signed"
      />
      <LabOutput name="Elevation committed">{committed === null ? 'none' : committed}</LabOutput>
    </>
  );
}

/** Values finer than a default format: every digit shows, and a capped field keeps its value. */
function Precise() {
  const [committed, setCommitted] = useState<number | null>(null);
  const show = (value: number | null) => setCommitted(value);
  return (
    <>
      <NumberField
        label="Ratio"
        description="Every digit of the value shows."
        defaultValue={1.23456}
        onCommit={show}
        data-lab-field="precise"
      />
      <NumberField
        label="Rate"
        description="Whole percents only; tabbing through keeps 0.12345."
        defaultValue={0.12345}
        formatOptions={{ style: 'percent', maximumFractionDigits: 0 }}
        onCommit={show}
        data-lab-field="capped"
      />
      <LabOutput name="Precise commit">{committed === null ? 'none' : committed}</LabOutput>
    </>
  );
}

/** The committed value is the caller's: the field stays dirty until Save. */
function SavedField() {
  const [saved, setSaved] = useState<number | null>(4);
  const [value, setValue] = useState<number | null>(4);
  return (
    <>
      <FieldMenus menu={['clear', 'reset', 'set-default']}>
        <NumberField
          label="Servings"
          showStepper
          value={value}
          onChange={setValue}
          committedValue={saved}
          defaultValue={2}
          showRestoreButton
          data-lab-field="dirty"
        />
      </FieldMenus>
      <Button onPress={() => setSaved(value)}>Save</Button>
      <LabOutput name="Saved">{saved === null ? 'empty' : saved}</LabOutput>
    </>
  );
}

function UnitSwitch() {
  const [unit, setUnit] = useState<'km' | 'mi'>('km');
  return (
    <div data-lab-demo="unit-switch">
      <NumberField
        label="Distance"
        showStepper
        defaultValue={12}
        endAdornment={
          <Button variant="ghost" size="xs" onPress={() => setUnit(unit === 'km' ? 'mi' : 'km')}>
            {unit}
          </Button>
        }
      />
      <LabOutput name="unit">{unit}</LabOutput>
    </div>
  );
}

function Affixes() {
  return (
    <>
      <NumberField
        label="Rent"
        defaultValue={1250}
        startAdornment="$"
        endAdornment="/mo"
        data-lab-field="rent"
      />
      <UiProvider locale="en-IN">
        <NumberField
          label="Budget"
          defaultValue={1_250_000}
          startAdornment="₹"
          data-lab-field="lakh"
        />
      </UiProvider>
    </>
  );
}

function LockedScrub() {
  const [isReadOnly, setReadOnly] = useState(false);
  const [committed, setCommitted] = useState<number | null>(4);
  return (
    <div data-lab-demo="locked-scrub">
      <NumberField
        label="Amount"
        description="Reaching 6 makes the field read-only and ends the scrub. Unlock, then press again to scrub."
        defaultValue={4}
        showScrubber
        isReadOnly={isReadOnly}
        onChange={(value) => {
          if (value !== null && value >= 6) setReadOnly(true);
        }}
        onCommit={setCommitted}
      />
      <Button onPress={() => setReadOnly(false)}>Unlock</Button>
      <LabOutput name="Scrub committed">{committed === null ? 'empty' : committed}</LabOutput>
    </div>
  );
}

function FastSteps() {
  const [committed, setCommitted] = useState<number | null>(40);
  return (
    <>
      <NumberField
        label="Opacity"
        showStepper
        description="Shift steps by 10, Alt by 0.1, with the arrows or the − and + buttons; drag the handle sideways to scrub. Releasing or cancelling ends the scrub."
        defaultValue={40}
        minValue={0}
        maxValue={100}
        smallStep={0.1}
        largeStep={10}
        showScrubber
        endAdornment="%"
        onCommit={setCommitted}
        data-lab-field="fast"
      />
      <LabOutput name="Opacity">{committed === null ? 'empty' : committed}</LabOutput>
    </>
  );
}

function TurningSteps() {
  const [committed, setCommitted] = useState<number | null>(90);
  return (
    <>
      <NumberField
        label="Angle"
        showStepper
        stepper="turn"
        description="The arrow at the start turns counterclockwise and raises the angle; the one at the end turns clockwise. Shift turns by 45."
        defaultValue={90}
        minValue={-180}
        maxValue={180}
        step={15}
        largeStep={45}
        endAdornment="°"
        onCommit={setCommitted}
        data-lab-field="turn"
      />
      <LabOutput name="Angle">{committed === null ? 'empty' : committed}</LabOutput>
    </>
  );
}

function FineSteps() {
  const [committed, setCommitted] = useState<number | null>(1e-7);
  return (
    <>
      <NumberField
        label="Fine increment"
        defaultValue={1e-7}
        step={1e-7}
        smallStep={1e-7}
        formatOptions={{ maximumFractionDigits: 10 }}
        onCommit={setCommitted}
        data-lab-field="fine"
      />
      <LabOutput name="Fine committed">{committed}</LabOutput>
    </>
  );
}

mountLab(
  <>
    <LabSection
      title="Number bases and units"
      description="The same numeric value in decimal, binary, octal and hexadecimal, with optional byte units. Nondecimal bases edit integers. The clamped address shows what its host kept when typing ends."
    >
      <Radices />
    </LabSection>
    <LabSection
      title="Layouts and states"
      description="Every label layout against every state, without step buttons (the default) and with them."
    >
      <StateMatrix
        axes={{ stepper: steppers, state: fieldStates, layout: fieldLayouts }}
        render={({ stepper, state, layout }) => (
          <Sample state={state} layout={layout} showStepper={stepper === 'shown'} />
        )}
      />
    </LabSection>
    <LabSection title="Range and step" description="Snapping and validating commits.">
      <Commit />
    </LabSection>
    <LabSection
      title="Formats and locales"
      description="Currency, percent, a German unit that refuses 1.5 (no locale groups digits that way) and a French decimal comma that also takes a typed dot. A dash typed as the sign reads as a minus in each of them."
    >
      <Formats />
      <SignedNumber />
    </LabSection>
    <LabSection
      title="Precise values"
      description="A value finer than the default three fraction digits shows whole; a field that rounds its display keeps the value when the reader only passes through."
    >
      <Precise />
    </LabSection>
    <LabSection
      title="Dirty, restore, undo and the field menu"
      description="Step the value, then restore, undo with Ctrl+Z, or open the field's menu (right-click it, or Shift+F10 in it)."
    >
      <SavedField />
    </LabSection>
    <LabSection
      title="Literal affixes"
      description="A prefix and suffix the locale cannot format, and the Indian lakh grouping of the en-IN locale."
    >
      <Affixes />
    </LabSection>
    <LabSection
      title="A control in an affix"
      description="The end affix holds a button that switches the unit; the step buttons keep their own roles."
    >
      <UnitSwitch />
    </LabSection>
    <LabSection
      title="Fast steps"
      description="Modifier steps from the arrow keys and the step buttons, and a scrub handle. A scrub the browser cancels (a pen leaving the screen) puts the start value back and saves nothing."
    >
      <FastSteps />
    </LabSection>
    <LabSection
      title="Turning steps"
      description="An angle that grows counterclockwise, with turning arrows for step buttons."
    >
      <TurningSteps />
    </LabSection>
    <NumberFieldPresetsSection />
    <NumberFieldDisplays />
    <NumberFieldUnitsSection />
    <NumberFieldUnitTypeSection />
    <NumberFieldSliderSections />
    <NumberFieldExactSections />
    <LabSection title="Lock during a scrub" description="A lock ends the current pointer gesture.">
      <LockedScrub />
    </LabSection>
    <LabSection
      title="Unreadable values"
      description="NaN and the infinities read as no value in every base: the field shows empty, a required one asks for a value, and the form submits nothing."
    >
      <StateMatrix
        axes={{ given: ['NaN', 'Infinity', '-Infinity'], base: ['decimal', 'hexadecimal'] }}
        render={({ given, base }) => (
          <NumberField
            label="Count"
            isRequired
            validationMode="immediate"
            radix={base === 'decimal' ? 10 : 16}
            defaultValue={Number(given)}
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Fine steps"
      description="Alt with an arrow preserves tiny decimal increments."
    >
      <FineSteps />
    </LabSection>
  </>,
);
