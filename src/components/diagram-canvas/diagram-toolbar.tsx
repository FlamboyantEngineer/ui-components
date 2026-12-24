'use client';

import { ExpandGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { commonStrings, diagramStrings } from '../../core/strings/index.js';
import { Button } from '../button/button.js';
import { SegmentedChoice } from '../segmented-choice/segmented-choice.js';
import { ZoomControlBase } from '../zoom-control/zoom-control.js';
import { diagramHooks as hooks } from './diagram-hooks.js';
import type { DiagramController } from './use-diagram-controller.js';

/** `canvas` draws the diagram; `outline` lists its nodes and their links. */
export type DiagramView = 'canvas' | 'outline';

interface DiagramToolbarProps {
  controller: DiagramController;
  view: DiagramView;
  /** The zoom control has a reset button to 100%. */
  showZoomReset: boolean;
  onViewChange: (view: DiagramView) => void;
}

/** The zoom control and fit button of the canvas, and the switch between canvas and outline. */
export function DiagramToolbar({
  controller,
  view,
  showZoomReset,
  onViewChange,
}: DiagramToolbarProps) {
  const strings = useText(commonStrings, diagramStrings);
  const { viewport, zoomTo, fit } = controller.view;
  return (
    <div {...hooks.slot('toolbar')}>
      {view === 'canvas' ? (
        <>
          <ZoomControlBase
            className={hooks.slotClass('zoom')}
            value={viewport.zoom}
            onChange={(zoom) => zoomTo(zoom)}
            resetValue={showZoomReset ? 100 : undefined}
            formatOptions={{ maximumFractionDigits: 0 }}
          />
          <Button
            className={hooks.slotClass('fit')}
            icon={ExpandGlyph}
            label={strings.diagramFit}
            tooltip={strings.diagramFit}
            size="sm"
            variant="ghost"
            isDisabled={controller.nodes.length === 0}
            onPress={fit}
          />
        </>
      ) : null}
      <SegmentedChoice
        className={hooks.slotClass('view-switch')}
        aria-label={strings.diagramView}
        isReadOnly={false}
        size="sm"
        sizing="content"
        options={[
          { id: 'canvas', label: strings.diagramCanvasView },
          { id: 'outline', label: strings.diagramOutlineView },
        ]}
        value={view}
        onChange={(next) => {
          if (next === 'canvas' || next === 'outline') onViewChange(next);
        }}
      />
    </div>
  );
}
