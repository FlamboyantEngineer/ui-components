import { type FormEvent, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { FieldMenus } from '../../src/components/field/menus/index.js';
import { Form } from '../../src/components/form/form.js';
import { PinInput, type PinInputType } from '../../src/components/pin-input/pin-input.js';
import { UiProvider } from '../../src/core/provider.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import {
  fieldLayouts,
  type FieldStateName,
  fieldStates,
  type SampleValues,
  useLabFieldState,
} from './field-states.js';
import { LabOutput } from './lab-output.js';

const types = ['numeric', 'alphanumeric', 'alphabetic'] as const satisfies readonly PinInputType[];
const looks = ['plain', 'masked', 'placeholder'] as const;
const sizes = ['xs', 'sm', 'md', 'lg'] as const;
const sizeStates = ['filled', 'partial', 'masked', 'invalid', 'disabled'] as const;
const wrongCode = () => ({ severity: 'error' as const, message: 'That code is wrong.' });
const sizeSample: Record<(typeof sizeStates)[number], string> = {
  filled: '4071',
  partial: '40',
  masked: '4071',
  invalid: '4071',
  disabled: '4071',
};

const samples: SampleValues<string> = {
  value: '2468',
  edited: '2469',
  invalid: '0000',
  warning: '1111',
  empty: '',
};

const typeSamples: Record<PinInputType, string> = {
  numeric: '4071',
  alphanumeric: 'K9P2',
  alphabetic: 'QXZW',
};

function Sample({
  state,
  layout,
}: {
  state: FieldStateName;
  layout: (typeof fieldLayouts)[number];
}) {
  const props = useLabFieldState(state, samples);
  return <PinInput label="PIN" length={4} labelLayout={layout} {...props} />;
}

/** The server accepts 135790; any other complete code shows its error until the code changes. */
function OneTimeCode() {
  const [completions, setCompletions] = useState<string[]>([]);
  const [rejected, setRejected] = useState<string | null>(null);
  const verify = (code: string) => {
    setCompletions((current) => [...current, code]);
    setRejected(code === '135790' ? null : code);
  };
  return (
    <>
      <PinInput
        label="Verification code"
        description="Enter the 6 digits we sent. The lab accepts 135790."
        length={6}
        autoComplete="one-time-code"
        enterKeyHint="done"
        onComplete={verify}
        validate={(value) =>
          value === rejected ? { severity: 'error', message: 'That code is not right.' } : null
        }
        showRestoreButton
        data-lab-field="otp"
      />
      <LabOutput name="Completed">
        {completions.length > 0 ? completions.join(', ') : 'none'}
      </LabOutput>
      <LabOutput name="Verified">{completions.at(-1) === '135790' ? 'yes' : 'no'}</LabOutput>
    </>
  );
}

/** A single digit is a complete code, but replacing it by typing only commits the new digit. */
function OneCellCode() {
  const [completed, setCompleted] = useState('none');
  return (
    <>
      <PinInput label="Single-digit code" length={1} defaultValue="2" onComplete={setCompleted} />
      <LabOutput name="Single digit completed">{completed}</LabOutput>
    </>
  );
}

/** The committed code is the caller's: the field stays dirty until Save. */
function DirtyAndRestore() {
  const [saved, setSaved] = useState('1357');
  const [value, setValue] = useState('1357');
  return (
    <>
      <FieldMenus menu={['clear', 'reset', 'set-default']}>
        <PinInput
          label="Door code"
          length={4}
          value={value}
          onChange={setValue}
          committedValue={saved}
          defaultValue="0000"
          showRestoreButton
          data-lab-field="dirty"
        />
      </FieldMenus>
      <Button onPress={() => setSaved(value)}>Save</Button>
      <LabOutput name="Saved">{saved}</LabOutput>
    </>
  );
}

/** The caller keeps three digits at most, so a pasted four-digit code never completes or commits. */
function CallerShaped() {
  const [value, setValue] = useState('');
  const [commits, setCommits] = useState<string[]>([]);
  return (
    <>
      <PinInput
        label="Short code"
        description="The caller keeps the first three digits; Tab away to commit them."
        length={4}
        value={value}
        onChange={(next) => setValue(next.slice(0, 3))}
        onCommit={(next) => setCommits((current) => [...current, next])}
        data-lab-field="capped"
      />
      <LabOutput name="Commits">{commits.length > 0 ? commits.join(', ') : 'none'}</LabOutput>
      <PinInput
        label="Imported code"
        description="A supplied code with a letter and extra digits stays invalid until edited."
        length={4}
        defaultValue="12x456"
        validationMode="immediate"
        data-lab-field="imported"
      />
    </>
  );
}

/** The form submits the joined code; a partly filled code blocks the submit. */
function InForm() {
  const [submitted, setSubmitted] = useState('none');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(String(new FormData(event.currentTarget).get('pin')));
  };
  return (
    <Form aria-label="Unlock" validationBehavior="aria" onSubmit={submit} data-lab-form="unlock">
      <PinInput
        label="Unlock PIN"
        length={4}
        name="pin"
        isConcealed
        isRequired
        data-lab-field="form"
      />
      <Button type="submit" variant="primary">
        Unlock
      </Button>
      <Button type="reset">Reset</Button>
      <LabOutput name="Submitted">{submitted}</LabOutput>
    </Form>
  );
}

mountLab(
  <>
    <LabSection title="Layouts and states" description="Every label layout against every state.">
      <StateMatrix
        axes={{ state: fieldStates, layout: fieldLayouts }}
        render={({ state, layout }) => <Sample state={state} layout={layout} />}
      />
    </LabSection>
    <LabSection
      title="Character types and looks"
      description="Digits, letters and digits, or letters only; masked or with a placeholder in empty cells. A letter an input method composes stays in its cell until it is committed."
    >
      <StateMatrix
        axes={{ type: types, look: looks }}
        render={({ type, look }) => (
          <PinInput
            label="Code"
            length={4}
            type={type}
            isConcealed={look === 'masked'}
            placeholder={look === 'placeholder' ? '○' : undefined}
            defaultValue={look === 'placeholder' ? '' : typeSamples[type]}
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Sizes"
      description="Each size of the shared control scale against filled, partly filled, masked, invalid and disabled cells. Click a cell to see its focus ring at that size; the narrow column wraps a long label."
    >
      <StateMatrix
        axes={{ size: sizes, state: sizeStates }}
        render={({ size, state }) => (
          <PinInput
            label={`Code, ${size}, ${state}`}
            size={size}
            length={4}
            isConcealed={state === 'masked'}
            defaultValue={sizeSample[state]}
            validate={state === 'invalid' ? wrongCode : undefined}
            validationMode="immediate"
            isDisabled={state === 'disabled'}
          />
        )}
      />
      <div style={{ inlineSize: '10rem' }} data-lab-demo="narrow-pin">
        <PinInput
          label="Verification code sent to the address on file"
          size="lg"
          length={6}
          defaultValue="123"
        />
      </div>
    </LabSection>
    <LabSection
      title="Separators"
      description="A six-character code read as two groups of three, and as three groups of two."
    >
      <PinInput label="Code in threes" length={6} separators={[3]} defaultValue="123456" />
      <PinInput label="Code in pairs" length={6} separators={[2, 4]} />
    </LabSection>
    <LabSection
      title="Right-to-left page"
      description="In Hebrew the label and the message run right to left, while the cells keep the code's left-to-right order and the arrow keys move as the cells run. Digits of other scripts, such as ١٢٣ or ４５６, are entered as ASCII digits."
    >
      <UiProvider locale="he-IL">
        <div dir="rtl" data-lab-demo="rtl">
          <PinInput label="קוד אימות" length={6} description="הקוד נשלח בהודעה" />
        </div>
      </UiProvider>
    </LabSection>
    <LabSection
      title="One-time code"
      description="Type, paste or autofill a code. onComplete runs when the code is finished or pasted whole, and on Enter; retyping a cell of a full code only commits. Ctrl+A selects the whole code: Backspace empties it, typing or pasting replaces it, and copy or cut take all of it."
    >
      <OneTimeCode />
    </LabSection>
    <LabSection
      title="Single-digit code"
      description="Type over the digit to edit it. Paste a digit or press Enter to complete the code."
    >
      <OneCellCode />
    </LabSection>
    <LabSection
      title="Codes the caller shapes"
      description="Completion follows the code the field renders, and a supplied code is checked as it is."
    >
      <CallerShaped />
    </LabSection>
    <LabSection
      title="Dirty, restore, undo and the field menu"
      description="Edit the code, or delete or cut a selected character (the later ones close up), then restore, undo with Ctrl+Z, or open the field's menu (right-click it, or Shift+F10 in it)."
    >
      <DirtyAndRestore />
    </LabSection>
    <LabSection
      title="In a form"
      description="Unlock with a partly filled PIN to see the message; Reset empties the PIN again."
    >
      <InForm />
    </LabSection>
  </>,
);
