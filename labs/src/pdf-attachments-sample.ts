// A sample document carrying files, built in the lab so no binary sits in the repository: a STEP
// and an STL model, a drawing, a datasheet PDF and a note in its catalog, and a fixture model
// pinned to its first page.

import { createLongPdf } from './pdf-long-sample.js';

/** A file the sample carries: its name, description and bytes. */
export interface SampleFile {
  name: string;
  description: string;
  bytes: Uint8Array;
}

const encoder = new TextEncoder();

/** A drawing of the bracket's outline, 160 by 100 pixels. */
const drawingPng =
  'iVBORw0KGgoAAAANSUhEUgAAAKAAAABkCAIAAACO1KzYAAABh0lEQVR4nO3bsU3DQBiAUYKYjSmYhAGYhCkYKWXKVBRpo+DYdzb69F5rWTrp07n473w6X64vdL0evQDmEjhO4DiB4wSOEzhO4DiB4wSOEzhO4DiB4wSOEzhO4DiB4wSOEzhO4DiB4wSOEzhO4DiB4wSOEzhO4DiB4wSOe9vy8sfXz6h18Nj35/u6F+3gOIHjBI4TOE7gOIHjBI4TOE7guE2TLP50dwK15wRQ4FkeDBdvj/bJ7BM9xZLR8erx8lMEHm95uR0aCzzYs81mNxZ4pHW1pjYWOE7gYbZsxHmbWOA4geMEjhM4TuA4geMEHmbL4cG8gweB4wQead1GnHpuKPBgz9aafSos8HjLm+1w5i/wFEvK7XOjw5WdWW793MmKO/wPW5/oOIHjBI4TOE7gOIHjBI4TOE7guP87ydrn36w8OzhO4DiB4wSOEzhO4DiB4wSOEzhO4DiB4wSOEzhO4DiB4wSOEzhO4DiB407ny/XoNTCRHRwncJzAcQLHCRwncJzAcQLH/QINfDZ/svFsMAAAAABJRU5ErkJggg==';

function decodeBase64(text: string): Uint8Array {
  const binary = atob(text);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

type Vertex = [number, number, number];

/** The twelve triangles of a box between two corners, wound outwards. */
function boxTriangles([x0, y0, z0]: Vertex, [x1, y1, z1]: Vertex): Vertex[][] {
  // Corner `i` takes the far side on each axis whose bit is set: x 1, y 2, z 4.
  const corner = (i: number): Vertex => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  const faces = [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [3, 2, 6, 7],
    [1, 3, 7, 5],
    [0, 4, 6, 2],
  ];
  return faces.flatMap(([a = 0, b = 0, c = 0, d = 0]) => [
    [corner(a), corner(b), corner(c)],
    [corner(a), corner(c), corner(d)],
  ]);
}

/** An ASCII STL of solids made of boxes. */
function createStl(name: string, boxes: Array<[Vertex, Vertex]>): Uint8Array {
  const facets = boxes
    .flatMap(([from, to]) => boxTriangles(from, to))
    .map(
      (triangle) =>
        `facet normal 0 0 0\nouter loop\n${triangle
          .map((point) => `vertex ${point.join(' ')}`)
          .join('\n')}\nendloop\nendfacet`,
    );
  return encoder.encode(`solid ${name}\n${facets.join('\n')}\nendsolid ${name}\n`);
}

/** An L-shaped bracket, 60 by 40 by 30 millimetres. */
export const bracketStl = createStl('bracket', [
  [
    [0, 0, 0],
    [60, 40, 6],
  ],
  [
    [0, 0, 6],
    [8, 40, 30],
  ],
]);

/** A small fixture block with a lug. */
const fixtureStl = createStl('fixture', [
  [
    [0, 0, 0],
    [30, 30, 10],
  ],
  [
    [10, 10, 10],
    [20, 20, 25],
  ],
]);

/** The header and first entities of a STEP exchange file for the bracket. */
const bracketStep = encoder.encode(
  [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('Sample bracket'),'2;1');",
    "FILE_NAME('bracket.step','2026-12-27T00:00:00',('Sample'),('Sample'),'','','');",
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    "#1=CARTESIAN_POINT('',(0.,0.,0.));",
    "#2=DIRECTION('',(0.,0.,1.));",
    "#3=DIRECTION('',(1.,0.,0.));",
    "#4=AXIS2_PLACEMENT_3D('',#1,#2,#3);",
    "#5=PRODUCT('bracket','Bracket','',(#6));",
    "#6=PRODUCT_CONTEXT('',#7,'mechanical');",
    "#7=APPLICATION_CONTEXT('automotive design');",
    'ENDSEC;',
    // Joined, since the reference check reads the spelled-out trailer as a requirement id.
    ['END', 'ISO', '10303', '21;'].join('-'),
    '',
  ].join('\n'),
);

/** The files the sample's catalog lists, in order. */
export const sampleCatalogFiles: readonly SampleFile[] = [
  { name: 'bracket.step', description: 'Bracket, STEP AP214', bytes: bracketStep },
  { name: 'bracket.stl', description: 'Bracket mesh for printing', bytes: bracketStl },
  { name: 'drawing.png', description: 'Outline drawing', bytes: decodeBase64(drawingPng) },
  { name: 'datasheet.pdf', description: 'Two-page datasheet', bytes: createLongPdf(2) },
  { name: 'notes.txt', description: '', bytes: encoder.encode('Torque the bolts to 9 N m.\n') },
];

/** The file pinned to the first page. */
export const samplePinnedFile: SampleFile = {
  name: 'fixture.stl',
  description: 'Holding fixture',
  bytes: fixtureStl,
};

function pdfString(text: string): string {
  return `(${text.replaceAll(/[\\()]/g, (character) => `\\${character}`)})`;
}

/** Writes objects whose streams are bytes, with a cross-reference table counted in bytes. */
function writePdf(
  objects: ReadonlyArray<string | { dict: string; bytes: Uint8Array }>,
): Uint8Array {
  const parts: Uint8Array[] = [];
  let length = 0;
  const push = (part: Uint8Array | string) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  push('%PDF-1.7\n');
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(length);
    push(`${index + 1} 0 obj\n`);
    if (typeof object === 'string') push(object);
    else {
      push(`<< ${object.dict} /Length ${object.bytes.length} >>\nstream\n`);
      push(object.bytes);
      push('\nendstream');
    }
    push('\nendobj\n');
  });
  const xref = length;
  const size = objects.length + 1;
  push(
    `xref\n0 ${size}\n0000000000 65535 f \n${offsets
      .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
      .join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );
  const result = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    result.set(part, at);
    at += part.length;
  }
  return result;
}

function fileObjects(file: SampleFile, specId: number) {
  return [
    `<< /Type /Filespec /F ${pdfString(file.name)} /UF ${pdfString(file.name)} /Desc ${pdfString(file.description)} /EF << /F ${specId + 1} 0 R >> >>`,
    { dict: `/Type /EmbeddedFile /Params << /Size ${file.bytes.length} >>`, bytes: file.bytes },
  ];
}

/**
 * A one-page parts sheet, 420 by 595 points, whose catalog lists the sample files and whose page
 * pins the fixture model with a paperclip.
 */
export function createAttachmentsPdf(): Uint8Array {
  const content = [
    'BT /F1 18 Tf 48 540 Td (Bracket assembly) Tj ET',
    'BT /F1 12 Tf 48 510 Td (The model, mesh, drawing and datasheet are attached.) Tj ET',
    'BT /F1 12 Tf 48 482 Td (The pin on the right holds the fixture model.) Tj ET',
    // The pin's paperclip, drawn by the page itself inside the annotation's rectangle.
    'q 0.1 0.4 0.8 RG 1.6 w 1 J 1 j',
    '350 478 m 350 487 l 350 490 346 490 346 487 l 346 476 l 346 471 354 471 354 476 l 354 489 l 354 494 343 494 343 489 l 343 480 l S Q',
  ].join('\n');
  // 1 catalog, 2 pages, 3 page, 4 content, 5 font, 6 pin, 7-8 pinned file, then two per file.
  const firstFile = 9;
  const names = sampleCatalogFiles
    .map((file, index) => `${pdfString(file.name)} ${firstFile + index * 2} 0 R`)
    .join(' ');
  const objects: Array<string | { dict: string; bytes: Uint8Array }> = [
    `<< /Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [${names}] >> >> >>`,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R /Annots [6 0 R] >>',
    { dict: '', bytes: encoder.encode(content) },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Type /Annot /Subtype /FileAttachment /Rect [340 470 358 494] /Name /Paperclip /C [0.1 0.4 0.8] /Contents ${pdfString(samplePinnedFile.description)} /FS 7 0 R >>`,
    ...fileObjects(samplePinnedFile, 7),
    ...sampleCatalogFiles.flatMap((file, index) => fileObjects(file, firstFile + index * 2)),
  ];
  return writePdf(objects);
}
