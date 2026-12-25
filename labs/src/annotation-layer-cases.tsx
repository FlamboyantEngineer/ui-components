// Cases of the annotation layer lab in which the layer's surroundings change how its anchors show:
// a zoomed surface around the layer, and sheets of different widths whose markers follow each
// sheet's edge; and cards whose own controls take the first press.

import { useLayoutEffect, useRef, useState } from 'react';
import {
  AnnotationLayer,
  type AnnotationLayerHandle,
  AnnotationMargin,
} from '../../src/components/annotation-layer/annotation-layer.js';
import { Button } from '../../src/components/button/button.js';
import type { Key } from '../../src/core/props.js';
import { namesOf } from './chrome/index.js';
import { ReviewMargin } from './review-margin.js';

const zooms = {
  'Actual size': [1, 1],
  'Zoom 150%': [1.5, 1.5],
  'Stretch 150% by 200%': [1.5, 2],
} as const;

type Zoom = keyof typeof zooms;

const resizableTargets = (
  <>
    <p>
      <textarea
        aria-label="Prep notes"
        id="retarget-prep"
        defaultValue="Chill the dough."
        style={{ resize: 'horizontal', maxWidth: '100%' }}
      />
    </p>
    <p>
      <textarea
        aria-label="Bake notes"
        id="retarget-bake"
        defaultValue="Bake until golden."
        style={{ resize: 'horizontal', maxWidth: '100%' }}
      />
    </p>
  </>
);

/** An annotation whose target changes while the content stays mounted. */
export function RetargetedNote() {
  const [target, setTarget] = useState<'prep' | 'bake'>('prep');
  return (
    <div data-lab-demo="retargeted-note">
      <Button size="sm" isSelected={target === 'prep'} onPress={() => setTarget('prep')}>
        Mark prep notes
      </Button>{' '}
      <Button size="sm" isSelected={target === 'bake'} onPress={() => setTarget('bake')}>
        Mark bake notes
      </Button>
      <AnnotationLayer annotations={[{ id: 'note', targetId: `retarget-${target}` }]}>
        {resizableTargets}
      </AnnotationLayer>
    </div>
  );
}

/**
 * A review drawn on a surface the caller zooms with a CSS scale, the same or different across and
 * down. A transform moves nothing the layer can observe, so the caller asks it to measure again.
 */
export function ZoomedReview() {
  const [zoom, setZoom] = useState<Zoom>('Zoom 150%');
  const [currentKey, setCurrentKey] = useState<Key | null>(null);
  const handleRef = useRef<AnnotationLayerHandle>(null);
  useLayoutEffect(() => handleRef.current?.remeasure(), [zoom]);
  const [scaleX, scaleY] = zooms[zoom];
  return (
    <div data-lab-demo="zoomed">
      <p>
        {namesOf(zooms).map((name) => (
          <Button
            key={name}
            size="sm"
            variant={name === zoom ? 'primary' : 'secondary'}
            onPress={() => setZoom(name)}
          >
            {name}
          </Button>
        ))}{' '}
        <Button size="sm" variant="ghost" onPress={() => setCurrentKey(null)}>
          Clear
        </Button>{' '}
        Current: <output data-lab-current>{currentKey ?? 'none'}</output>
      </p>
      <div style={{ height: 320, overflow: 'auto' }}>
        <div
          data-lab-zoom={zoom}
          style={{ width: 560, transform: `scale(${scaleX}, ${scaleY})`, transformOrigin: '0 0' }}
        >
          <AnnotationLayer
            annotations={[{ id: 'glaze', targetId: 'zoomed-glaze' }]}
            currentKey={currentKey}
            onCurrentKeyChange={setCurrentKey}
            handleRef={handleRef}
          >
            <p>
              Brush with milk, <span id="zoomed-glaze">dust with sugar</span> and bake.
            </p>
            <ReviewMargin renderCard={() => 'Glaze note'} />
          </AnnotationLayer>
        </div>
      </div>
    </div>
  );
}

const sheetNotes = [
  { id: 'flour', targetId: 'sheet-flour', sheet: 'wide' },
  { id: 'rest', targetId: 'sheet-rest', sheet: 'narrow' },
] as const;

/** How far the narrow sheet's edge sits before the wide one's, in pixels. */
const narrowInset = 120;

/**
 * Two sheets, the second narrower, with a marker per note: each marker starts at its own sheet's
 * edge, so the margin follows the narrow sheet in by the difference.
 */
export function StaggeredSheets() {
  const sheetOf = (id: Key) => sheetNotes.find((note) => note.id === id)?.sheet;
  return (
    <div data-lab-demo="staggered">
      <AnnotationLayer annotations={sheetNotes.map(({ id, targetId }) => ({ id, targetId }))}>
        <div>
          <p style={{ width: 360 }}>
            Sift the <span id="sheet-flour">flour twice</span> before folding it in.
          </p>
          <p style={{ width: 360 - narrowInset }}>
            Let the dough <span id="sheet-rest">rest an hour</span>.
          </p>
        </div>
        <AnnotationMargin
          aria-label="Sheet notes"
          presentation="icons"
          getInlineOffset={(annotation) => (sheetOf(annotation.id) === 'narrow' ? -narrowInset : 0)}
          renderCard={(annotation) => `Note on ${String(annotation.id)}`}
        />
      </AnnotationLayer>
    </div>
  );
}

const taskNotes = [
  { id: 'oven', targetId: 'task-oven', text: 'Check the oven runs hot.' },
  { id: 'tins', targetId: 'task-tins', text: 'Line the tins with paper.' },
  { id: 'cool', targetId: 'task-cool', text: 'Cool on a rack.' },
] as const;

/**
 * Notes close together, the current one taller with a reply line, each with a Done button: a press on
 * the Done of a note below the current one marks it done before the notes move around it.
 */
export function PressedControls() {
  const [currentKey, setCurrentKey] = useState<Key | null>('oven');
  const [done, setDone] = useState<readonly Key[]>([]);
  const open = taskNotes.filter((note) => !done.includes(note.id));
  return (
    <div data-lab-demo="pressed">
      <p>
        Current: <output data-lab-current>{currentKey ?? 'none'}</output> Done:{' '}
        <output data-lab-done>{done.join(', ') || 'none'}</output>
      </p>
      <AnnotationLayer
        annotations={open.map(({ id, targetId }) => ({ id, targetId }))}
        currentKey={currentKey}
        onCurrentKeyChange={setCurrentKey}
      >
        <p>
          <span id="task-oven">Heat the oven</span>, <span id="task-tins">grease the tins</span> and{' '}
          <span id="task-cool">set out a rack</span>.
        </p>
        <ReviewMargin
          aria-label="Task notes"
          renderCard={(annotation, { isCurrent }) => {
            const note = taskNotes.find((each) => each.id === annotation.id);
            return (
              <div>
                <p>{note?.text}</p>
                {isCurrent ? <p>Reply to this note, or mark it done.</p> : null}
                <Button size="sm" onPress={() => setDone((current) => [...current, annotation.id])}>
                  Done
                </Button>
              </div>
            );
          }}
        />
      </AnnotationLayer>
    </div>
  );
}
