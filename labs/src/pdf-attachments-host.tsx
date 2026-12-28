// The lab's stand-in for a host's file viewers, which the PDF viewer hands every file it does not
// draw itself: STL meshes on a canvas the reader turns by dragging, a STEP file's header, and text.

import { type PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { PdfAttachmentFile } from '../../src/components/pdf-viewer/pdf-viewer.js';

type Point = [number, number, number];
type Triangle = [Point, Point, Point];

/** The triangles of an ASCII STL. */
function readStl(bytes: Uint8Array): Triangle[] {
  const text = new TextDecoder().decode(bytes);
  const points = [...text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((match): Point => [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ]);
  const triangles: Triangle[] = [];
  for (let index = 0; index + 2 < points.length; index += 3) {
    const [a, b, c] = points.slice(index, index + 3);
    if (a && b && c) triangles.push([a, b, c]);
  }
  return triangles;
}

/** The middle of the points' extent on one axis. */
function middle(points: readonly Point[], axis: 0 | 1 | 2): number {
  const values = points.map((point) => point[axis]);
  return (Math.min(...values) + Math.max(...values)) / 2;
}

function rotate([x, y, z]: Point, yaw: number, pitch: number): Point {
  const x1 = x * Math.cos(yaw) - y * Math.sin(yaw);
  const y1 = x * Math.sin(yaw) + y * Math.cos(yaw);
  return [
    x1,
    y1 * Math.cos(pitch) - z * Math.sin(pitch),
    y1 * Math.sin(pitch) + z * Math.cos(pitch),
  ];
}

function subtract(a: Point, b: Point): Point {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Point, b: Point): Point {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** Paints the mesh with flat shading, far triangles first, fitted to the canvas. */
function paintMesh(canvas: HTMLCanvasElement, triangles: Triangle[], yaw: number, pitch: number) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const all = triangles.flat();
  const centre: Point = [middle(all, 0), middle(all, 1), middle(all, 2)];
  const place = (point: Point) => rotate(subtract(point, centre), yaw, pitch);
  const turned = triangles.map(([a, b, c]): Triangle => [place(a), place(b), place(c)]);
  const extent = Math.max(...turned.flat().map(([x, , z]) => Math.max(Math.abs(x), Math.abs(z))));
  const scale = (Math.min(canvas.width, canvas.height) * 0.42) / (extent || 1);
  const style = getComputedStyle(canvas);
  const ink = style.color;
  context.clearRect(0, 0, canvas.width, canvas.height);
  const ordered = turned
    .map((triangle) => ({ triangle, depth: triangle.reduce((sum, [, y]) => sum + y, 0) }))
    .sort((a, b) => b.depth - a.depth);
  for (const { triangle } of ordered) {
    const [a, b, c] = triangle;
    const normal = cross(subtract(b, a), subtract(c, a));
    const length = Math.hypot(...normal) || 1;
    // Lit from the viewer's upper left; faces turned away are not drawn.
    if (normal[1] > 0) continue;
    const light = Math.max(0.25, (-normal[1] * 0.6 + normal[2] * 0.6 - normal[0] * 0.3) / length);
    context.beginPath();
    for (const [x, , z] of triangle)
      context.lineTo(canvas.width / 2 + x * scale, canvas.height / 2 - z * scale);
    context.closePath();
    // Opaque faces, so the painter's order hides those behind; a thin edge keeps the shape.
    context.fillStyle = `color-mix(in srgb, ${ink} ${Math.round((1 - light) * 60 + 15)}%, Canvas)`;
    context.fill();
    context.strokeStyle = context.fillStyle;
    context.stroke();
  }
}

function MeshView({ file }: { file: PdfAttachmentFile }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [angles, setAngles] = useState({ yaw: -0.7, pitch: 0.45 });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const triangles = useMemo(() => readStl(file.bytes), [file.bytes]);
  useEffect(() => {
    if (canvasRef.current) paintMesh(canvasRef.current, triangles, angles.yaw, angles.pitch);
  }, [triangles, angles]);
  const onMove = (event: PointerEvent) => {
    if (!drag) return;
    setDrag({ x: event.clientX, y: event.clientY });
    setAngles((previous) => ({
      yaw: previous.yaw + (event.clientX - drag.x) / 100,
      pitch: previous.pitch + (event.clientY - drag.y) / 100,
    }));
  };
  return (
    <figure className="lab-model-view" data-lab-model={file.name}>
      <canvas
        ref={canvasRef}
        width={480}
        height={320}
        role="img"
        aria-label={`${file.name}, ${triangles.length} triangles`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setDrag({ x: event.clientX, y: event.clientY });
        }}
        onPointerMove={onMove}
        onPointerUp={() => setDrag(null)}
      />
      <figcaption>
        Host model viewer (lab stand-in): {triangles.length} triangles. Drag to turn.
      </figcaption>
    </figure>
  );
}

/** A STEP file's header lines, as a host's reader might summarise one before tessellating it. */
function StepSummary({ file }: { file: PdfAttachmentFile }) {
  const text = new TextDecoder().decode(file.bytes);
  const header = text.slice(text.indexOf('HEADER;'), text.indexOf('ENDSEC;') + 7);
  const entities = (text.match(/^#\d+=/gm) ?? []).length;
  return (
    <figure className="lab-model-view" data-lab-model={file.name}>
      <pre>{header}</pre>
      <figcaption>
        Host STEP reader (lab stand-in): {entities} entities. A real host tessellates the model and
        shows it in its 3D view here.
      </figcaption>
    </figure>
  );
}

/** Draws the files the PDF viewer leaves to the host; `undefined` keeps the viewer's notice. */
export function renderLabAttachment(file: PdfAttachmentFile) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'stl') return <MeshView file={file} />;
  if (extension === 'step' || extension === 'stp') return <StepSummary file={file} />;
  if (extension === 'txt')
    return <pre className="lab-model-view">{new TextDecoder().decode(file.bytes)}</pre>;
  return undefined;
}
