// Cases of the layout lab for toolbar rows: overflow, loading rows and attached groups.
import { type CSSProperties, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Stack } from '../../src/components/layout/layout.js';
import { SelectField } from '../../src/components/select-field/select-field.js';
import {
  ToolbarRow,
  ToolbarRowGroup,
  type ToolbarRowOverflow,
  ToolbarRowSeparator,
} from '../../src/components/toolbar-row/index.js';
import {
  CopyGlyph,
  DeleteGlyph,
  EditGlyph,
  MinusGlyph,
  PlusGlyph,
  RedoGlyph,
  RefreshGlyph,
  SaveGlyph,
  UndoGlyph,
} from '../../src/core/glyphs.js';
import { StateMatrix } from './chrome/index.js';

const frameStyle = (width: number): CSSProperties => ({
  width,
  outline: '1px dotted currentColor',
});

/** A row of grouped tools, one group attached, too long for a narrow host. */
function KitchenTools({
  name,
  overflow,
  showEdgeFades,
  showScrollButtons = true,
}: {
  name: string;
  overflow: ToolbarRowOverflow;
  showEdgeFades?: boolean | undefined;
  showScrollButtons?: boolean;
}) {
  return (
    <ToolbarRow
      aria-label={name}
      overflow={overflow}
      showEdgeFades={showEdgeFades}
      showScrollButtons={showScrollButtons}
      justify="start"
      space="xs"
    >
      <ToolbarRowGroup aria-label={`History, ${name}`} attached>
        <Button icon={UndoGlyph} label="Undo" size="sm" />
        <Button icon={RedoGlyph} label="Redo" size="sm" />
      </ToolbarRowGroup>
      <ToolbarRowSeparator />
      <ToolbarRowGroup aria-label={`Clipboard, ${name}`}>
        <Button icon={CopyGlyph} label="Copy" size="sm" />
        <Button icon={EditGlyph} label="Edit" size="sm" />
        <Button icon={DeleteGlyph} label="Delete" size="sm" />
      </ToolbarRowGroup>
      <ToolbarRowSeparator />
      <ToolbarRowGroup aria-label={`Recipe, ${name}`}>
        <Button size="sm" variant="ghost">
          Add step
        </Button>
        <Button size="sm" variant="ghost">
          Scale servings
        </Button>
      </ToolbarRowGroup>
    </ToolbarRow>
  );
}

/** Each overflow in a 240px host. */
export function ToolbarOverflow() {
  return (
    <StateMatrix
      axes={{ overflow: ['wrap', 'scroll', 'none'] }}
      render={({ overflow }) => (
        <div style={{ ...frameStyle(240), overflow: 'hidden' }}>
          <KitchenTools name={`Recipe tools, ${overflow}`} overflow={overflow} />
        </div>
      )}
    />
  );
}

/** A scrolling row without and with its opt-in edge fades. */
export function ToolbarEdgeFades() {
  return (
    <StateMatrix
      axes={{ fades: ['off', 'on'] }}
      render={({ fades }) => (
        <div style={{ ...frameStyle(240), overflow: 'hidden' }}>
          <KitchenTools
            name={`Recipe tools, fades ${fades}`}
            overflow="scroll"
            showEdgeFades={fades === 'on' || undefined}
          />
        </div>
      )}
    />
  );
}

/** Attached and regular groups, in both orientations. */
export function AttachedGroups() {
  const densities = ['default', 'attached'] as const;
  return (
    <StateMatrix
      axes={{ density: densities, orientation: ['horizontal', 'vertical'] }}
      render={({ density, orientation }) => (
        <ToolbarRow
          aria-label={`Zoom, ${density}, ${orientation}`}
          orientation={orientation}
          justify="start"
        >
          <ToolbarRowGroup
            aria-label={`Zoom steps, ${density}, ${orientation}`}
            attached={density === 'attached'}
          >
            <Button icon={MinusGlyph} label="Zoom out" size="sm" />
            <Button icon={RefreshGlyph} label="Reset zoom" size="sm" />
            <Button icon={PlusGlyph} label="Zoom in" size="sm" />
          </ToolbarRowGroup>
        </ToolbarRow>
      )}
    />
  );
}

/** The row stays loading, in place but unpainted and inert, until the editor below has started. */
export function LoadingToolbar() {
  const [isStarted, setIsStarted] = useState(false);
  return (
    <div data-lab-demo="loading-toolbar">
      <Button size="sm" onPress={() => setIsStarted((started) => !started)}>
        {isStarted ? 'Restart editor' : 'Start editor'}
      </Button>
      <div style={frameStyle(320)}>
        <ToolbarRow
          aria-label="Note tools"
          isLoading={!isStarted}
          justify="start"
          variant="surface"
        >
          <Button icon={UndoGlyph} label="Undo" size="sm" />
          <Button icon={RedoGlyph} label="Redo" size="sm" />
          <Button icon={SaveGlyph} label="Save" size="sm" />
        </ToolbarRow>
        <p data-lab-output="editor">{isStarted ? 'Editor ready.' : 'Editor starting…'}</p>
      </div>
    </div>
  );
}

const overflowModes = ['wrap', 'scroll', 'none'] as const;

/** Changing the dividers, the overflow or the orientation keeps a typed draft and its focus. */
export function PresentationChanges() {
  const [divided, setDivided] = useState(false);
  const [overflow, setOverflow] = useState<(typeof overflowModes)[number]>('wrap');
  const [isVertical, setVertical] = useState(false);
  const nextOverflow = overflowModes[(overflowModes.indexOf(overflow) + 1) % overflowModes.length];
  return (
    <div data-lab-case="presentation">
      <ToolbarRow role="group" justify="start" aria-label="Presentation">
        <Button size="sm" onPress={() => setDivided(!divided)}>
          {divided ? 'Hide dividers' : 'Show dividers'}
        </Button>
        <Button size="sm" onPress={() => setOverflow(nextOverflow ?? 'wrap')}>
          Overflow: {overflow}
        </Button>
        <Button size="sm" onPress={() => setVertical(!isVertical)}>
          {isVertical ? 'Horizontal' : 'Vertical'}
        </Button>
      </ToolbarRow>
      <Stack divided={divided} space="sm">
        <input aria-label="Stack note" placeholder="Stack note" />
        <input aria-label="Second note" placeholder="Second note" />
      </Stack>
      <div style={frameStyle(240)}>
        <ToolbarRow
          aria-label="Search tools"
          justify="start"
          overflow={overflow}
          orientation={isVertical ? 'vertical' : 'horizontal'}
        >
          <input aria-label="Search" placeholder="Search" />
          <Button size="sm" startIcon={CopyGlyph}>
            Duplicate
          </Button>
          <Button size="sm" startIcon={RefreshGlyph}>
            Refresh
          </Button>
          <Button size="sm" startIcon={SaveGlyph}>
            Save
          </Button>
        </ToolbarRow>
      </div>
    </div>
  );
}

/** Paging buttons are optional; focus still reveals tools in the scrolling strip. */
export function ToolbarScrollButtons() {
  return (
    <StateMatrix
      axes={{ buttons: ['off', 'on'] }}
      render={({ buttons }) => (
        <div style={frameStyle(240)}>
          <KitchenTools
            name={`Recipe tools, buttons ${buttons}`}
            overflow="scroll"
            showScrollButtons={buttons === 'on'}
          />
        </div>
      )}
    />
  );
}

/** Fitting controls keep their requested alignment; overflow always leaves the first tool reachable. */
export function ToolbarAlignment() {
  return (
    <StateMatrix
      axes={{ justify: ['start', 'center', 'end'], width: ['fit', 'overflow'] }}
      render={({ justify, width }) => (
        <div style={frameStyle(width === 'fit' ? 520 : 180)}>
          <ToolbarRow
            overflow="scroll"
            justify={justify}
            aria-label={`Alignment tools, ${justify}, ${width}`}
          >
            {['First tool', 'Second tool', 'Third tool', 'Fourth tool', 'Last tool'].map(
              (label) => (
                <Button key={label} size="sm">
                  {label}
                </Button>
              ),
            )}
          </ToolbarRow>
        </div>
      )}
    />
  );
}

const textStyles = [
  { id: 'body', label: 'Body' },
  { id: 'title', label: 'Title' },
  { id: 'heading', label: 'Heading' },
];

/**
 * A select and a native select among tools: Left and Right walk the row past them without
 * changing their value; Enter, Space or Down open the list, the only place the value changes.
 */
export function ToolbarPickers() {
  const [style, setStyle] = useState<string | number | null>('body');
  return (
    <div data-lab-case="pickers" style={frameStyle(520)}>
      <ToolbarRow aria-label="Text tools" justify="start" space="xs">
        <Button icon={UndoGlyph} label="Undo" size="sm" />
        <SelectField
          label="Text style"
          labelLayout="control-only"
          options={textStyles}
          value={style}
          onChange={setStyle}
        />
        <SelectField
          mode="native"
          label="Size"
          labelLayout="control-only"
          options={[
            { id: 'small', label: 'Small' },
            { id: 'large', label: 'Large' },
          ]}
          defaultValue="small"
        />
        <Button icon={RedoGlyph} label="Redo" size="sm" />
      </ToolbarRow>
      <p data-lab-output="style">Style: {String(style)}</p>
    </div>
  );
}
