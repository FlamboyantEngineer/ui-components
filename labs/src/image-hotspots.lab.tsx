import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  ImageHotspots,
  type ImageHotspotsItem,
} from '../../src/components/image-hotspots/index.js';
import type { Key } from '../../src/core/props.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import {
  brokenImageSrc,
  frontHotspots,
  frontPanel,
  type FrontPanelState,
  rearHotspots,
  rearPanel,
} from './image-hotspots-samples.js';
import { LabReadout } from './lab-output.js';

const states = ['plain', 'pressed', 'disabled', 'advisory'] as const;
const zooms = ['100', '200'] as const;
const powerHotspot = { id: 'power', x: 10, y: 25, width: 10, height: 15 };
const typedHotspots: readonly ImageHotspotsItem[] = [
  { ...powerHotspot, id: 1, label: 'Numeric hotspot' },
  { id: '1', label: 'Text hotspot', x: 12, y: 66.5, width: 11, height: 22 },
];

const cellHotspot: Record<(typeof states)[number], Partial<ImageHotspotsItem>> = {
  plain: {},
  pressed: { isPressed: true },
  disabled: { isDisabled: true },
  advisory: { tone: 'warning', message: 'Check first' },
};

/** The caller's answer to a pressed key: toggles that state, or records a plain press. */
function applyAction(state: FrontPanelState, id: Key): FrontPanelState {
  if (id === 'power') return { ...state, power: !state.power };
  if (id === 'output-a' || id === 'inset-a') return { ...state, outputA: !state.outputA };
  if (id === 'output-b') return { ...state, outputB: !state.outputB };
  return state;
}

/** The front panel driven by caller state: shared toggles, a disabled fuse and a dispatch log. */
function FrontPanel() {
  const [state, setState] = useState<FrontPanelState>({
    power: true,
    outputA: false,
    outputB: true,
    isFuseMissing: true,
  });
  const [zoom, setZoom] = useState(100);
  const [log, setLog] = useState<Key[]>([]);
  return (
    <div data-lab-demo="front-panel">
      <ImageHotspots
        aria-label="Front panel controls"
        src={frontPanel.src}
        alt="Drawing of a front panel with switches, a dial, lamps and a fuse holder"
        width={frontPanel.width}
        height={frontPanel.height}
        hotspots={frontHotspots(state)}
        zoom={zoom}
        onZoomChange={setZoom}
        showZoomReset
        zoomsOnWheel
        onAction={(id) => {
          setLog((entries) => [...entries.slice(-5), id]);
          setState((current) => applyAction(current, id));
        }}
      />
      <LabReadout name="zoom" label="Zoom" value={zoom} />
      <LabReadout name="log" label="Dispatched keys" value={log.join(', ') || 'none'} />
      <LabReadout name="output-a" label="Output A" value={state.outputA ? 'on' : 'off'} />
      <Button
        size="sm"
        onPress={() =>
          setState((current) => ({ ...current, isFuseMissing: !current.isFuseMissing }))
        }
      >
        {state.isFuseMissing ? 'Fit the fuse' : 'Remove the fuse'}
      </Button>
    </div>
  );
}

/** One surface whose image changes: each panel brings its own size and hotspots. */
function ChangingImage() {
  const [panelId, setPanelId] = useState<'front' | 'rear' | 'broken' | 'blank'>('rear');
  const [pressed, setPressed] = useState<Key>('none');
  const panel = panelId === 'front' ? frontPanel : rearPanel;
  const hotspots =
    panelId === 'front'
      ? frontHotspots({ power: true, outputA: false, outputB: false, isFuseMissing: false })
      : rearHotspots;
  return (
    <div data-lab-demo="changing-image">
      <p>
        <Button size="sm" isSelected={panelId === 'rear'} onPress={() => setPanelId('rear')}>
          Rear panel
        </Button>{' '}
        <Button size="sm" isSelected={panelId === 'front'} onPress={() => setPanelId('front')}>
          Front panel
        </Button>{' '}
        <Button size="sm" isSelected={panelId === 'broken'} onPress={() => setPanelId('broken')}>
          Unavailable image
        </Button>{' '}
        <Button size="sm" isSelected={panelId === 'blank'} onPress={() => setPanelId('blank')}>
          No image address
        </Button>
      </p>
      <ImageHotspots
        aria-label="Panel controls"
        src={panelId === 'blank' ? ' ' : panelId === 'broken' ? brokenImageSrc : panel.src}
        alt={panelId === 'broken' ? 'Side panel' : `Drawing of the ${panel.name.toLowerCase()}`}
        width={panel.width}
        height={panel.height}
        hotspots={hotspots}
        onAction={setPressed}
      />
      <LabReadout name="pressed" label="Last pressed" value={String(pressed)} />
    </div>
  );
}

/** Each press reverses the order, so the second press checks the currently focused hotspot. */
function TypedHotspotOrder() {
  const [actions, setActions] = useState<Key[]>([]);
  return (
    <div data-lab-demo="typed-hotspots">
      <ImageHotspots
        aria-label="Typed hotspot controls"
        src={frontPanel.src}
        alt=""
        width={frontPanel.width}
        height={frontPanel.height}
        hotspots={actions.length % 2 === 0 ? typedHotspots : [...typedHotspots].reverse()}
        onAction={(key) => setActions((current) => [...current, key])}
      />
      <LabReadout
        name="typed-actions"
        label="Pressed keys"
        value={actions.map((key) => `${typeof key} ${String(key)}`).join(', ') || 'none'}
      />
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Caller-owned panel"
      description="The caller holds every state. Power, Output A and Output B are toggles; Output A also has an inset copy that shows the same state. With the power off the outputs refuse presses. The fuse holder is disabled with a visible warning until the fuse is fitted. Focus the image and press + or -, or roll the wheel over it, to zoom, Tab to reach each hotspot and Enter or Space to press it. At 400%, pan near a corner and press - to keep that area centred while zooming out."
    >
      <FrontPanel />
    </LabSection>
    <LabSection
      title="Changing the image"
      description="Change the panel to load a different image, size and hotspot list. Unavailable image shows a failed request. No image address shows an immediate alert. The hotspots stay pressable in both cases."
    >
      <ChangingImage />
    </LabSection>
    <LabSection
      title="Reordering hotspots"
      description="The two hotspot IDs both spell 1. One is a number and the other is text. Pressing either reverses their order while keeping focus on the same hotspot."
    >
      <TypedHotspotOrder />
    </LabSection>
    <LabSection
      title="Fit in a narrow panel"
      description="Zoom in once to 125%. With classic scrollbars, the image and Power marker keep their size as the bars appear. Reset fits the image in the panel again."
    >
      <div data-lab-demo="narrow-panel" style={{ inlineSize: 494, maxInlineSize: '100%' }}>
        <ImageHotspots
          aria-label="Narrow front panel controls"
          src={frontPanel.src}
          alt=""
          width={frontPanel.width}
          height={frontPanel.height}
          hotspots={[{ ...powerHotspot, label: 'Power' }]}
          showZoomReset
        />
      </div>
    </LabSection>
    <LabSection
      title="Deeper zoom levels"
      description="zoomLevels gives the control, the keys and the wheel levels of the caller's own, here up to 1600% for the small marks of a panel."
    >
      <div data-lab-demo="zoom-levels" style={{ inlineSize: 494, maxInlineSize: '100%' }}>
        <ImageHotspots
          aria-label="Front panel up close"
          src={frontPanel.src}
          alt=""
          width={frontPanel.width}
          height={frontPanel.height}
          hotspots={[{ ...powerHotspot, label: 'Power' }]}
          zoomLevels={[100, 200, 400, 800, 1600]}
          zoomsOnWheel
        />
      </div>
    </LabSection>
    <LabSection
      title="Hotspot states and zoom"
      description="One hotspot over the power switch in each state, at 100% and 200% of the fit. The rectangle stays on the switch at every zoom."
    >
      <StateMatrix
        axes={{ state: states, zoom: zooms }}
        render={({ state, zoom }) => (
          <ImageHotspots
            aria-label={`Panel ${state} ${zoom}%`}
            src={frontPanel.src}
            alt=""
            width={frontPanel.width}
            height={frontPanel.height}
            defaultZoom={Number(zoom)}
            hotspots={[
              {
                ...powerHotspot,
                label: `Power ${state}`,
                ...cellHotspot[state],
              },
            ]}
          />
        )}
      />
    </LabSection>
  </>,
);
