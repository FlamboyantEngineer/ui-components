import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  ColorField,
  type ColorFieldFormat,
  type ColorFieldHueControl,
} from '../../src/components/color-field/color-field.js';
import { FieldMenus } from '../../src/components/field/menus/index.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { AlphaScales } from './color-field-alpha-scales.js';
import {
  fieldLayouts,
  type FieldStateName,
  fieldStates,
  useLabFieldState,
} from './field-states.js';
import { useHostOpen } from './lab-open-state.js';
import { LabOutput } from './lab-output.js';

const formats = ['hex', 'rgb', 'hsl', 'hsb'] as const satisfies readonly ColorFieldFormat[];
// A swatch's color with each amount of alpha, and none at all.
const swatchColors = {
  opaque: '#336699',
  half: '#33669980',
  clear: '#33669900',
  empty: null,
} as const;
// The first color comes back at the end: each place is its own swatch.
const swatches = ['#cc3300', '#e69500', '#2e8b57', '#336699', '#7b4fa0', '#4d4d4d', '#cc3300'];

function Sample({
  state,
  layout,
  allowsTyping,
}: {
  state: FieldStateName;
  layout: (typeof fieldLayouts)[number];
  allowsTyping?: boolean;
}) {
  const props = useLabFieldState<string | null>(state, {
    value: '#336699',
    edited: '#cc3300',
    invalid: '#ffffff',
    warning: '#ffff00',
    empty: null,
  });
  return <ColorField label="Accent" labelLayout={layout} allowsTyping={allowsTyping} {...props} />;
}

function Picking() {
  const [changed, setChanged] = useState('none');
  const [committed, setCommitted] = useState('none');
  return (
    <>
      <ColorField
        label="Marker"
        defaultValue="#2e8b57"
        description="Pick in the area, the hue slider or the hex input, which also reads rgb(), hsl() and color names; the color commits on close."
        onChange={(value) => setChanged(value ?? 'empty')}
        onCommit={(value) => setCommitted(value ?? 'empty')}
        data-lab-field="picking"
      />
      <ColorField label="Highlight" isRequired defaultValue="#ffd700" data-lab-field="required" />
      <ColorField label="Border" placeholder="Same as the text" data-lab-field="placeholder" />
      <LabOutput name="Changed">{changed}</LabOutput>
      <LabOutput name="Committed">{committed}</LabOutput>
    </>
  );
}

/** The picker edits the hue on a wheel or a slider; switching keeps the color and the picker. */
function HueWheel() {
  const [hueControl, setHueControl] = useState<ColorFieldHueControl>('wheel');
  const [color, setColor] = useState<string | null>('hsba(200, 60%, 70%, 0.8)');
  return (
    <>
      <ColorField
        label="Tint"
        value={color}
        onChange={setColor}
        valueFormat="hsb"
        hueControl={hueControl}
        description="Drag around the ring or use the arrow keys on it: only the hue changes."
        data-lab-field="hue-wheel"
      />
      <Button
        variant="secondary"
        size="sm"
        onPress={() => setHueControl(hueControl === 'wheel' ? 'slider' : 'wheel')}
      >
        {hueControl === 'wheel' ? 'Use a hue slider' : 'Use a hue wheel'}
      </Button>
      <LabOutput name="Hue control">{hueControl}</LabOutput>
      <LabOutput name="Tint">{color ?? 'empty'}</LabOutput>
    </>
  );
}

function Formats() {
  const [format, setFormat] = useState<ColorFieldFormat>('rgb');
  const [committed, setCommitted] = useState('none');
  return (
    <>
      <ColorField
        label="Overlay"
        defaultValue="rgba(51, 102, 153, 0.5)"
        format={format}
        onFormatChange={setFormat}
        formats={['hex', 'rgb', 'hsl']}
        allowsTransparency
        description="Switch the format in the picker; with transparency allowed, the value keeps its alpha as #rrggbbaa. Each input is labelled by its channel's initial; roll the wheel over a channel to step it."
        onCommit={(value) => setCommitted(value ?? 'empty')}
        data-lab-field="formats"
      />
      <ColorField
        label="Ink"
        defaultValue="rgb(51, 102, 153)"
        defaultFormat="hsl"
        formats={['hsl', 'hsb']}
        valueFormat="rgb"
        description="Edits in HSL or HSB and stores rgb() text."
        onCommit={(value) => setCommitted(value ?? 'empty')}
        data-lab-field="value-format"
      />
      <LabOutput name="Format">{format}</LabOutput>
      <LabOutput name="Format committed">{committed}</LabOutput>
    </>
  );
}

function Transparency() {
  const [committed, setCommitted] = useState('none');
  return (
    <>
      <ColorField
        label="Fill"
        defaultValue="#336699"
        allowsTransparency
        onCommit={(value) => setCommitted(value ?? 'empty')}
        data-lab-field="transparency"
      />
      <ColorField
        label="Stroke"
        defaultValue="#336699"
        onCommit={(value) => setCommitted(value ?? 'empty')}
        data-lab-field="opaque"
      />
      <ColorField
        label="Shade"
        defaultValue="#33669980"
        description="Translucent without allowsTransparency: the picker offers opacity, with # above the hex input, until it closes on an opaque color."
        onCommit={(value) => setCommitted(value ?? 'empty')}
        data-lab-field="auto-alpha"
      />
      <LabOutput name="Transparency committed">{committed}</LabOutput>
    </>
  );
}

function Presets() {
  const [committed, setCommitted] = useState('none');
  return (
    <>
      <ColorField
        label="Label color"
        defaultValue="#336699"
        swatches={swatches}
        allowsEyeDropper
        description="Pick a preset swatch; Clear and the screen picker share the footer below the presets. Closing the picker while sampling the screen discards the sample."
        onCommit={(value) => setCommitted(value ?? 'empty')}
        data-lab-field="presets"
      />
      <LabOutput name="Preset committed">{committed}</LabOutput>
    </>
  );
}

const translucentSwatches = ['#336699', '#33669980', 'rgba(204, 51, 0, 0.25)', '#2e8b5700'];

/** Colors with and without alpha in the closed field's swatch and among the presets. */
function TranslucentPresets() {
  return (
    <ColorField
      label="Overlay tint"
      defaultValue="#33669980"
      swatches={translucentSwatches}
      allowsTransparency
      description="The trigger's swatch and the presets show a checkerboard through a translucent color."
      data-lab-field="translucent-presets"
    />
  );
}

/** Why the eye dropper button shows or not here: the browser's EyeDropper API, on a secure page. */
function eyeDropperAvailability(): string {
  if ('EyeDropper' in window) return 'available';
  if (!window.isSecureContext) return 'unavailable: this page is not a secure context';
  return 'unavailable: this browser has no EyeDropper API (desktop Chromium has one)';
}

/** The optional eye dropper, on and off, with what it sampled and committed. */
function EyeDropperDemo() {
  const [value, setValue] = useState<string | null>('#336699');
  const [committed, setCommitted] = useState('none');
  const availability = eyeDropperAvailability();
  return (
    <>
      <LabOutput name="Eye dropper">{availability}</LabOutput>
      <ColorField
        label="Sampled color"
        value={value}
        onChange={setValue}
        allowsEyeDropper
        description="allowsEyeDropper: the picker's footer has a Pick a color from the screen button where the browser can sample the screen. Press it, then click anywhere on the screen; Escape cancels the sample and leaves the color as it was. Without the API the button is left out and the color is picked as usual."
        onCommit={(next) => setCommitted(next ?? 'empty')}
        data-lab-field="eye-dropper"
      />
      <LabOutput name="Sampled value">{value ?? 'empty'}</LabOutput>
      <LabOutput name="Sampled committed">{committed}</LabOutput>
      <ColorField
        label="Unsampled color"
        defaultValue="#336699"
        description="Without allowsEyeDropper (the default) the picker has no eye dropper, in any browser."
        data-lab-field="no-eye-dropper"
      />
    </>
  );
}

function Typing() {
  const [committed, setCommitted] = useState('none');
  const [typed, setTyped] = useState('#2e8b57');
  return (
    <>
      <ColorField
        label="Text color"
        defaultValue="#2e8b57"
        allowsTyping
        spellCheck={false}
        autoComplete="off"
        swatches={swatches}
        description="Type hex, rgb(), hsl() or a color name such as rebeccapurple: a color is the value as it is typed; Enter, or leaving the field, commits. Enter and Escape that an input method composition owns stay with it."
        onChange={(value) => setTyped(value ?? 'empty')}
        onCommit={(value) => setCommitted(value ?? 'empty')}
        showRestoreButton
        data-lab-field="typing"
      />
      <LabOutput name="Typed value">{typed}</LabOutput>
      <LabOutput name="Typed committed">{committed}</LabOutput>
    </>
  );
}

/** The committed value is the caller's: the field stays dirty until Save. */
function Saved() {
  const [saved, setSaved] = useState<string | null>('#336699');
  const [value, setValue] = useState<string | null>('#336699');
  return (
    <>
      <FieldMenus menu={['clear', 'reset', 'set-default']}>
        <ColorField
          label="Theme"
          value={value}
          onChange={setValue}
          committedValue={saved}
          defaultValue="#000000"
          showRestoreButton
          data-lab-field="dirty"
        />
      </FieldMenus>
      <Button onPress={() => setSaved(value)}>Save</Button>
      <LabOutput name="Saved">{saved ?? 'empty'}</LabOutput>
    </>
  );
}

/** Each named field submits its stored value once; the typed input adds no second entry. */
function FormValue() {
  const [entries, setEntries] = useState('none');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setEntries(
          [...data.entries()].map(([name, entry]) => `${name}=${String(entry)}`).join(' '),
        );
      }}
    >
      <ColorField label="Brand" name="brand" defaultValue="#336699" format="rgb" />
      <ColorField label="Highlight" name="highlight" defaultValue="#e69500" allowsTyping />
      <button type="submit">Submit</button>
      <LabOutput name="Form">{entries}</LabOutput>
    </form>
  );
}

/** The host holds whether the picker is open (see `useHostOpen`), and can lock the field. */
function HostOpen() {
  const host = useHostOpen('color picker');
  return (
    <div data-lab-demo="host-open">
      <ColorField label="Host-opened color" defaultValue="#336699" {...host.props} />
      {host.panel}
    </div>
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
      title="Typing across states"
      description="A swatch button and a text input instead of the text trigger."
    >
      <StateMatrix
        axes={{ state: fieldStates }}
        render={({ state }) => <Sample state={state} layout="label-control" allowsTyping />}
      />
    </LabSection>
    <LabSection
      title="Formats"
      description="The color text in each format, with transparency allowed or not, for an opaque and a translucent color. A color shown with alpha always offers opacity in its picker; allowsTransparency also offers it for an opaque color."
    >
      <StateMatrix
        axes={{
          format: formats,
          transparency: ['allowed', 'off'],
          color: ['translucent', 'opaque'],
        }}
        render={({ format, transparency, color }) => (
          <ColorField
            label={`Accent, ${format}`}
            format={format}
            allowsTransparency={transparency === 'allowed'}
            defaultValue={color === 'opaque' ? '#336699' : 'rgba(51, 102, 153, 0.75)'}
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Transparency"
      description="With allowsTransparency the picker always offers opacity: an alpha slider over a checkerboard and an Alpha input, with # above the hex input. Without it an opaque color is edited alone, with no # label, and a translucent one still gets the opacity controls."
    >
      <Transparency />
    </LabSection>
    <AlphaScales />
    <LabSection
      title="Hue wheel"
      description="A wheel hue control edits the hue on a ring in place of the slider, keeping saturation, brightness and alpha; the button switches back to the slider."
    >
      <HueWheel />
    </LabSection>
    <LabSection
      title="Format choice and stored format"
      description="The picker's format choice, channel inputs and alpha slider."
    >
      <Formats />
    </LabSection>
    <LabSection
      title="Sizes"
      description="The swatch follows the field's size, keeping the same inset from the frame at xs, sm, md and lg, picked or typed."
    >
      <StateMatrix
        axes={{ entry: ['picked', 'typed'], size: ['xs', 'sm', 'md', 'lg'] }}
        render={({ entry, size }) => (
          <ColorField
            label={`Accent ${entry} ${size}`}
            labelLayout="control-only"
            size={size}
            allowsTyping={entry === 'typed'}
            defaultValue="#2e8b57"
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Translucent swatches"
      description="The closed field's swatch over a checkerboard: opaque, half-opaque, fully transparent and empty, at xs, sm, md and lg, and translucent presets."
    >
      <StateMatrix
        axes={{ color: ['opaque', 'half', 'clear', 'empty'], size: ['xs', 'sm', 'md', 'lg'] }}
        render={({ color, size }) => (
          <ColorField
            label={`Tint ${color} ${size}`}
            size={size}
            allowsTransparency
            defaultValue={swatchColors[color]}
          />
        )}
      />
      <TranslucentPresets />
    </LabSection>
    <LabSection title="Preset swatches and eye dropper" description="Presets beside the picker.">
      <Presets />
    </LabSection>
    <LabSection
      title="Eye dropper"
      description="An optional screen sampler: on and off, where this browser can sample the screen, and what a sample or a cancelled one leaves."
    >
      <EyeDropperDemo />
    </LabSection>
    <LabSection title="Typing a color" description="The closed field takes typed colors.">
      <Typing />
    </LabSection>
    <LabSection title="Picking and clearing" description="Backspace on the trigger clears too.">
      <Picking />
    </LabSection>
    <LabSection
      title="Dirty, restore, undo and the field menu"
      description="Pick, then restore, undo with Ctrl+Z, or open the field's menu (right-click it, or Shift+F10 in it)."
    >
      <Saved />
    </LabSection>
    <LabSection
      title="Unreadable stored color"
      description="A stored value that is no color shows no color and is invalid."
    >
      <ColorField label="Imported color" defaultValue="not-a-color" data-lab-field="unreadable" />
    </LabSection>
    <LabSection title="Form value" description="A named field submits its stored color.">
      <FormValue />
    </LabSection>
    <LabSection
      title="Open state"
      description="The host holds whether the picker is open: Open opens it, and Close and the locks wait two seconds so you can open it first. Each request the field makes shows before the host grants it; the picked color commits as the picker closes, and a locked field stays closed."
    >
      <HostOpen />
    </LabSection>
  </>,
);
