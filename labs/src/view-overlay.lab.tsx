import { useState } from 'react';
import { Banner } from '../../src/components/banner/banner.js';
import { Button } from '../../src/components/button/button.js';
import { Legend } from '../../src/components/legend/index.js';
import {
  ToolCard,
  ViewOverlay,
  viewOverlayAnchors,
  ViewOverlayItem,
} from '../../src/components/view-overlay/index.js';
import { MinusGlyph, PlusGlyph } from '../../src/core/glyphs.js';
import { LabSection, mountLab } from './chrome/index.js';

/** A drawn view: a plain picture of shapes, standing in for a canvas or a map. */
function Drawing({ label, height = 360 }: { label: string; height?: number }) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 600 360"
      preserveAspectRatio="xMidYMid slice"
      style={{ display: 'block', width: '100%', height }}
    >
      <rect width="600" height="360" fill="var(--ref-surface)" />
      <path
        d="M0 260 C120 200 220 300 340 240 S520 140 600 180"
        fill="none"
        stroke="var(--ref-category-5)"
        strokeWidth="10"
      />
      <path
        d="M60 0 L180 360 M0 120 L600 90 M420 0 L380 360"
        stroke="var(--ref-category-0)"
        strokeWidth="4"
      />
      <rect
        x="230"
        y="120"
        width="120"
        height="80"
        rx="8"
        fill="var(--ref-category-1)"
        opacity="0.5"
      />
      <circle cx="470" cy="250" r="34" fill="var(--ref-category-2)" opacity="0.5" />
    </svg>
  );
}

function ToolsDemo() {
  const [zoom, setZoom] = useState(100);
  const [measuring, setMeasuring] = useState(true);
  const [layers, setLayers] = useState(true);
  return (
    <div data-lab-demo="tools">
      <ViewOverlay
        overlays={
          <>
            <ViewOverlayItem anchor="top" label="View tools" isToolbar>
              <Button
                variant="ghost"
                size="sm"
                icon={MinusGlyph}
                label="Zoom out"
                onPress={() => setZoom((value) => Math.max(25, value - 25))}
              />
              <Button variant="ghost" size="sm" onPress={() => setZoom(100)}>{`${zoom}%`}</Button>
              <Button
                variant="ghost"
                size="sm"
                icon={PlusGlyph}
                label="Zoom in"
                onPress={() => setZoom((value) => value + 25)}
              />
              <Button variant="ghost" size="sm" onPress={() => setMeasuring(true)}>
                Measure
              </Button>
              <Button variant="ghost" size="sm" onPress={() => setLayers(true)}>
                Layers
              </Button>
            </ViewOverlayItem>
            <ViewOverlayItem anchor="top-start" label="Hint">
              Drag to pan
            </ViewOverlayItem>
            <ViewOverlayItem anchor="bottom-start" label="Scale">
              0 — 200 m
            </ViewOverlayItem>
            <ViewOverlayItem anchor="bottom-end" label="Credits">
              Sample data
            </ViewOverlayItem>
            {measuring ? (
              <ToolCard title="Measure distance" onClose={() => setMeasuring(false)}>
                <span>Click two points on the view.</span>
                <span>Distance: 412 m</span>
              </ToolCard>
            ) : null}
            {layers ? (
              <ToolCard title="Layers" onClose={() => setLayers(false)}>
                <Legend
                  label="Map layers"
                  isFullWidth
                  items={[
                    { id: 'roads', label: 'Roads', mark: 'line', color: 'var(--ref-category-0)' },
                    { id: 'water', label: 'Water', mark: 'line', color: 'var(--ref-category-5)' },
                    { id: 'parks', label: 'Parks', mark: 'square', color: 'var(--ref-category-1)' },
                    { id: 'sites', label: 'Sites', mark: 'dot', color: 'var(--ref-category-2)' },
                  ]}
                />
              </ToolCard>
            ) : null}
          </>
        }
      >
        <Drawing label="Map of the sample town" />
      </ViewOverlay>
    </div>
  );
}

function AnchorsDemo() {
  return (
    <div data-lab-demo="anchors">
      <ViewOverlay
        overlays={viewOverlayAnchors.map((anchor) => (
          <ViewOverlayItem key={anchor} anchor={anchor} label={anchor}>
            {anchor}
          </ViewOverlayItem>
        ))}
      >
        <Drawing label="Plain view" height={280} />
      </ViewOverlay>
    </div>
  );
}

function BannerDemo() {
  return (
    <div data-lab-demo="banner">
      <ViewOverlay
        overlays={
          <ViewOverlayItem anchor="bottom" label="Update" isFramed={false}>
            <Banner
              tone="info"
              title="A newer drawing is available."
              actions={<Button size="sm">Reload</Button>}
            />
          </ViewOverlayItem>
        }
      >
        <Drawing label="View with a message" height={220} />
      </ViewOverlay>
    </div>
  );
}

function ViewOverlayLab() {
  return (
    <>
      <LabSection
        title="Tools over a view"
        description="A toolbar at the top, notes in three corners and two tool cards at the top end, one under the other; none lies on another, and the view beside them takes every press."
      >
        <ToolsDemo />
      </LabSection>
      <LabSection title="Every anchor" description="One overlay at each of the nine anchors.">
        <AnchorsDemo />
      </LabSection>
      <LabSection
        title="A message over a view"
        description="A banner in an overlay without its own frame."
      >
        <BannerDemo />
      </LabSection>
    </>
  );
}

mountLab(<ViewOverlayLab />);
