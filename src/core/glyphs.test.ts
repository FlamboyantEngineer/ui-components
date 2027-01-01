// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { glyphModulePaths, glyphPathEntries, glyphPaths } from '../../test/glyph-paths.js';
// oxlint-disable-next-line import/no-namespace -- reads every export of the module, which is the point
import * as fileGlyphStrokes from './file-glyph-strokes.js';
// oxlint-disable-next-line import/no-namespace -- reads every export of the module, which is the point
import * as glyphStrokes from './glyph-strokes.js';
// oxlint-disable-next-line import/no-namespace -- reads every export of the module, which is the point
import * as core from './index.js';

const byText = (a = '', b = '') => a.localeCompare(b);
const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8');

/** The glyph names the spec lists. */
function specNames() {
  const spec = read('specs/PROVIDER.md');
  const list = /built-in glyphs \(([^)]*)\)/.exec(spec)?.[1] ?? '';
  return [...list.matchAll(/`([^`]+)`/g)].map(([, name]) => name);
}

/** The members of the `GlyphName` union. */
function typeNames() {
  const types = read('src/core/glyph-types.ts');
  const union = /export type GlyphName =([^;]*);/.exec(types)?.[1] ?? '';
  return [...union.matchAll(/'([^']+)'/g)].map(([, name]) => name);
}

/** A value the core entry exports. */
type CoreExport = (typeof core)[keyof typeof core];

/** The glyph name a core export carries, when it is a glyph component. */
function glyphNameOf(value: CoreExport | undefined): string | undefined {
  return typeof value === 'function' && 'glyphName' in value && typeof value.glyphName === 'string'
    ? value.glyphName
    : undefined;
}

/** The core entry's exports by name. */
const coreExports = new Map<string, CoreExport>(Object.entries(core));

/** The names of the glyph components the core entry exports. */
function exportedNames() {
  return Object.values(core).flatMap((value) => {
    const name = glyphNameOf(value);
    return name === undefined ? [] : [name];
  });
}

describe('built-in glyph names', () => {
  it('UIC-PROVIDER-2.1 lists the same glyphs in the spec, the type and the exports', () => {
    const names = typeNames();
    expect(names.length).toBeGreaterThan(100);
    expect(new Set(names).size).toBe(names.length);
    expect(specNames().sort(byText)).toEqual([...names].sort(byText));
    expect(exportedNames().sort(byText)).toEqual([...names].sort(byText));
  });
});

describe('tabular formatting glyphs', () => {
  it('UIC-PROVIDER-2.1 exports each formatting glyph under its provider key', () => {
    const exports = {
      FontFamilyGlyph: 'font-family',
      FontSizeGlyph: 'font-size',
      NumberFormatGlyph: 'number-format',
      PercentGlyph: 'percent',
      CurrencyGlyph: 'currency',
      ScientificNotationGlyph: 'scientific-notation',
      FractionGlyph: 'fraction',
      UnitGlyph: 'unit',
      IncreaseDecimalsGlyph: 'increase-decimals',
      DecreaseDecimalsGlyph: 'decrease-decimals',
      CellAlignmentGlyph: 'cell-alignment',
      AlignTopLeftGlyph: 'align-top-left',
      AlignTopCenterGlyph: 'align-top-center',
      AlignTopRightGlyph: 'align-top-right',
      AlignMiddleLeftGlyph: 'align-middle-left',
      AlignMiddleCenterGlyph: 'align-middle-center',
      AlignMiddleRightGlyph: 'align-middle-right',
      AlignBottomLeftGlyph: 'align-bottom-left',
      AlignBottomCenterGlyph: 'align-bottom-center',
      AlignBottomRightGlyph: 'align-bottom-right',
      TableBorderTopGlyph: 'table-border-top',
      TableBorderRightGlyph: 'table-border-right',
      TableBorderBottomGlyph: 'table-border-bottom',
      TableBorderLeftGlyph: 'table-border-left',
      TableBorderAllGlyph: 'table-border-all',
      TableBorderOutsideGlyph: 'table-border-outside',
      TableBorderNoneGlyph: 'table-border-none',
      WrapTextGlyph: 'wrap-text',
      MergeCellsGlyph: 'merge-cells',
      UnmergeCellsGlyph: 'unmerge-cells',
      CutGlyph: 'cut',
      TextAlignLeftGlyph: 'text-align-left',
      TextAlignCenterGlyph: 'text-align-center',
      TextAlignRightGlyph: 'text-align-right',
      TextAlignJustifyGlyph: 'text-align-justify',
      BookOpenGlyph: 'book-open',
      MapPinGlyph: 'map-pin',
      BugGlyph: 'bug',
      SettingsGlyph: 'settings',
      SignOutGlyph: 'sign-out',
    } satisfies Record<string, string>;
    for (const [name, key] of Object.entries(exports)) {
      expect(glyphNameOf(coreExports.get(name)), name).toBe(key);
    }
  });

  it('UIC-PROVIDER-2.1 draws every alignment, border and decimal choice as its own mark', () => {
    const groups = [
      ['top', 'middle', 'bottom'].flatMap((v) =>
        ['Left', 'Center', 'Right'].map((h) => `align${v[0]?.toUpperCase()}${v.slice(1)}${h}Path`),
      ),
      ['textAlignLeftPath', 'textAlignCenterPath', 'textAlignRightPath', 'textAlignJustifyPath'],
      ['increaseDecimalsPath', 'decreaseDecimalsPath', 'plusPath', 'minusPath'],
      ['cellAlignmentPath', 'alignMiddleCenterPath'],
    ];
    const paths = new Map(glyphPathEntries);
    for (const group of groups) {
      const drawn = group.map((name) => paths.get(name));
      expect(drawn.every(Boolean), group.join()).toBe(true);
      expect(new Set(drawn).size, group.join()).toBe(group.length);
    }
    const borders = Object.entries(glyphStrokes)
      .filter(([name]) => name.startsWith('border'))
      .map(([, strokes]) => JSON.stringify(strokes));
    expect(new Set([...borders, glyphPaths.borderAllPath]).size).toBe(7);
  });
});

describe('left chat bubble glyphs', () => {
  it('UIC-PROVIDER-2.1 exports the left chat bubble and its plus mark under their keys', () => {
    const exports = {
      ChatBubbleLeftGlyph: 'chat-bubble-left',
      ChatBubbleLeftPlusGlyph: 'chat-bubble-left-plus',
    };
    for (const [name, key] of Object.entries(exports)) {
      expect(glyphNameOf(coreExports.get(name)), name).toBe(key);
    }
  });

  it('UIC-PROVIDER-2.1 draws the plus inside the left chat bubble', () => {
    const { chatBubbleLeftPath, chatBubbleLeftPlusPath } = glyphPaths;
    expect(chatBubbleLeftPlusPath.startsWith(chatBubbleLeftPath)).toBe(true);
    expect(chatBubbleLeftPlusPath).not.toBe(chatBubbleLeftPath);
  });
});

describe('view navigation glyphs', () => {
  it('UIC-PROVIDER-2.1 exports pan, zoom, zoom to fit and orbit under their provider keys', () => {
    const exports = {
      PanGlyph: 'pan',
      ZoomGlyph: 'zoom',
      ZoomFitGlyph: 'zoom-fit',
      OrbitGlyph: 'orbit',
    };
    for (const [name, key] of Object.entries(exports)) {
      expect(glyphNameOf(coreExports.get(name)), name).toBe(key);
    }
  });

  it('UIC-PROVIDER-2.1 hatches the cutaway with thin strokes over a full-width outline', () => {
    const [outline, hatching] = glyphStrokes.cutawayStrokes;
    expect(outline?.strokeWidth).toBeUndefined();
    expect(hatching?.strokeWidth).toBe(1);
  });

  it('UIC-PROVIDER-2.1 draws the orbit axis as dashed runs above and below a solid sphere and ring', () => {
    const [body, ...axis] = glyphStrokes.orbitStrokes;
    expect(body?.dashArray).toBeUndefined();
    expect(axis.map((stroke) => stroke.d)).toEqual(['M12 2.25V6', 'M12 18v3.75']);
    expect(axis.every((stroke) => stroke.dashArray !== undefined)).toBe(true);
  });

  it('UIC-PROVIDER-2.1 exports the vertical centers alignment, the cube, the cutaway, the spheres, the simulation glyphs and compaction under their provider keys', () => {
    const exports = {
      AlignVerticalCentersGlyph: 'align-vertical-centers',
      CubePerspectiveGlyph: 'cube-perspective',
      CutawayGlyph: 'cutaway',
      SphereFacetedGlyph: 'sphere-faceted',
      SphereWireframeGlyph: 'sphere-wireframe',
      SourceGlyph: 'source',
      BoundaryGlyph: 'boundary',
      ProbeGlyph: 'probe',
      ResultsGlyph: 'results',
      ThermalGlyph: 'thermal',
      ElectricalGlyph: 'electrical',
      ElectromagneticGlyph: 'electromagnetic',
      CompactionGlyph: 'compaction',
      GitBranchGlyph: 'git-branch',
      TagGlyph: 'tag',
      CloudGlyph: 'cloud',
    };
    for (const [name, key] of Object.entries(exports)) {
      expect(glyphNameOf(coreExports.get(name)), name).toBe(key);
    }
  });

  it('UIC-PROVIDER-2.1 draws the ruler laid diagonally with five ticks', () => {
    const [outline, ...ticks] = glyphPaths.rulerPath.split('M').filter(Boolean);
    expect(outline?.endsWith('Z')).toBe(true);
    expect(ticks).toHaveLength(5);
  });

  it('UIC-PROVIDER-2.1 draws pan and the zooms apart from search and the move and expand arrows', () => {
    const drawn = [
      glyphPaths.panPath,
      glyphPaths.zoomPerspectivePath,
      glyphPaths.zoomFitPath,
      glyphPaths.magnifyingGlassPath,
      glyphPaths.arrowsUpDownPath,
      glyphPaths.arrowsPointingOutPath,
    ];
    expect(new Set(drawn).size).toBe(drawn.length);
  });
});

describe('file-type glyphs', () => {
  it('UIC-PROVIDER-2.1 exports each file-type glyph under its provider key', () => {
    const exports = {
      FileMarkdownGlyph: 'file-markdown',
      FileSchematicGlyph: 'file-schematic',
      FileCircuitBoardGlyph: 'file-circuit-board',
      FileSymbolLibraryGlyph: 'file-symbol-library',
      FileFootprintLibraryGlyph: 'file-footprint-library',
      FileGerberGlyph: 'file-gerber',
      File3dModelGlyph: 'file-3d-model',
      FilePdfGlyph: 'file-pdf',
    } satisfies Record<string, string>;
    for (const [name, key] of Object.entries(exports)) {
      expect(glyphNameOf(coreExports.get(name)), name).toBe(key);
    }
  });

  it('UIC-PROVIDER-2.1 draws the file types that hold an emblem on the document, and the rest in the badge', () => {
    const onDocument = [
      glyphPaths.documentPdfPath,
      glyphPaths.documentDataPath,
      glyphPaths.documentGerberPath,
      glyphPaths.document3dModelPath,
    ];
    for (const path of onDocument) {
      expect(path.startsWith(glyphPaths.documentPath), path).toBe(true);
      expect(path.length).toBeGreaterThan(glyphPaths.documentPath.length);
    }
    expect(new Set(onDocument).size).toBe(onDocument.length);
    const badges = [
      glyphPaths.fileBadgeImagePath,
      glyphPaths.fileBadgeSpreadsheetPath,
      glyphPaths.fileBadgeMarkdownPath,
    ];
    const badge = badges[0]?.slice(0, (badges[0]?.indexOf('Z') ?? 0) + 1) ?? '';
    for (const path of badges) expect(path.startsWith(badge), path).toBe(true);
    expect(new Set(badges).size).toBe(badges.length);
  });

  it('UIC-PROVIDER-2.1 draws plain files, archives, video and audio from Heroicons, without the badge', () => {
    const exports = {
      DocumentGlyph: 'document',
      FileDocumentGlyph: 'file-document',
      ArchiveBoxGlyph: 'archive-box',
      FilmGlyph: 'film',
      FileAudioGlyph: 'file-audio',
      FileDataGlyph: 'file-data',
    } satisfies Record<string, string>;
    for (const [name, key] of Object.entries(exports)) {
      expect(glyphNameOf(coreExports.get(name)), name).toBe(key);
    }
    for (const retired of ['FileGlyph', 'FileTextGlyph', 'FileArchiveGlyph', 'FileVideoGlyph']) {
      expect(coreExports.has(retired), retired).toBe(false);
    }
  });

  it('UIC-PROVIDER-2.1 paints the circuit board and schematic in fixed colors on a filled tile', () => {
    for (const strokes of [
      fileGlyphStrokes.circuitBoardStrokes,
      fileGlyphStrokes.schematicStrokes,
    ]) {
      expect(strokes.every((stroke) => stroke.color?.startsWith('#'))).toBe(true);
      expect(strokes[0]?.fill).toMatch(/^#/);
      expect(strokes[0]?.d).toBe(fileGlyphStrokes.circuitBoardStrokes[0]?.d);
    }
    expect(fileGlyphStrokes.circuitBoardStrokes[0]?.fill).not.toBe(
      fileGlyphStrokes.schematicStrokes[0]?.fill,
    );
  });

  it('UIC-PROVIDER-2.1 draws both libraries as the same book in fixed colors', () => {
    const symbol = fileGlyphStrokes.symbolLibraryStrokes;
    const footprint = fileGlyphStrokes.footprintLibraryStrokes;
    for (const strokes of [symbol, footprint]) {
      expect(strokes.every((stroke) => stroke.color?.startsWith('#'))).toBe(true);
    }
    const book = symbol.slice(0, 4);
    expect(footprint.slice(0, 4)).toEqual(book);
    expect(book.map((stroke) => stroke.fill)).not.toContain(
      fileGlyphStrokes.schematicStrokes[0]?.fill,
    );
    expect(symbol.slice(4)).not.toEqual(footprint.slice(4));
  });
});

describe('text color and size glyphs', () => {
  it('UIC-PROVIDER-2.1 exports each text color and size glyph under its provider key', () => {
    const exports = {
      FontColorGlyph: 'font-color',
      BackgroundColorGlyph: 'background-color',
      IncreaseFontSizeGlyph: 'increase-font-size',
      DecreaseFontSizeGlyph: 'decrease-font-size',
    } satisfies Record<string, string>;
    for (const [name, key] of Object.entries(exports)) {
      expect(glyphNameOf(coreExports.get(name)), name).toBe(key);
    }
  });

  it('UIC-PROVIDER-2.1 keeps the color glyphs above the swatch band and the size steps apart', () => {
    for (const path of [glyphPaths.fontColorPath, glyphPaths.backgroundColorPath]) {
      const ys = [...path.matchAll(/[ML](-?[\d.]+)[ ,](-?[\d.]+)/g)].map(([, , y]) => Number(y));
      expect(Math.max(...ys)).toBeLessThanOrEqual(19.5);
    }
    const sizes = [
      glyphPaths.increaseFontSizePath,
      glyphPaths.decreaseFontSizePath,
      glyphPaths.fontSizePath,
      glyphPaths.fontFamilyPath,
      glyphPaths.fontColorPath,
    ];
    expect(new Set(sizes).size).toBe(sizes.length);
  });
});

describe('playback and tool glyphs', () => {
  it('UIC-PROVIDER-2.1 exports the playback glyphs and the wrench and screwdriver under their provider keys', () => {
    const exports = {
      BackwardGlyph: 'backward',
      ForwardGlyph: 'forward',
      PlayCircleGlyph: 'play-circle',
      ArrowPathRoundedSquareGlyph: 'arrow-path-rounded-square',
      WrenchScrewdriverGlyph: 'wrench-screwdriver',
      TurnCounterclockwiseGlyph: 'turn-counterclockwise',
      TurnClockwiseGlyph: 'turn-clockwise',
    };
    for (const [name, key] of Object.entries(exports)) {
      expect(glyphNameOf(coreExports.get(name)), name).toBe(key);
    }
  });
});

describe('built-in glyph paths', () => {
  it('UIC-PROVIDER-2.1 carries only drawn Heroicons paths, with the MIT notice', () => {
    const glyphs = glyphModulePaths.map(read).join('\n');
    for (const [name, path] of glyphPathEntries) {
      expect(glyphs, name).toMatch(new RegExp(`createGlyph\\([^)]*\\b${name}\\b`));
      expect(path, name).toMatch(/^[Mm][-\d.\s]/);
    }
    for (const [name, strokes] of Object.entries({ ...glyphStrokes, ...fileGlyphStrokes })) {
      expect(glyphs, name).toMatch(new RegExp(`createGlyph\\([^)]*\\b${name}\\b`));
      for (const stroke of strokes) expect(stroke.d, name).toMatch(/^M[-\d.\s]/);
    }
    for (const module of ['glyphs', 'file-glyphs', 'text-glyphs']) {
      const notice = read(`src/core/${module}.tsx`);
      expect(notice).toContain('MIT License');
      expect(notice).toContain('Copyright (c) Tailwind Labs, Inc.');
    }
  });

  it('UIC-PROVIDER-2.1 draws each lone dot as an open circle that renders at small sizes', () => {
    const dot = /a\.3\.3 0 1 1-\.6 0 \.3\.3 0 1 1 \.6 0$/;
    for (const name of [
      'informationCirclePath',
      'questionMarkCirclePath',
      'exclamationCirclePath',
      'warningTrianglePath',
      'gripVerticalPath',
      'abbreviationPath',
      'signalSlashPath',
      'wrenchPath',
      'wrenchScrewdriverPath',
      'increaseDecimalsPath',
      'decreaseDecimalsPath',
    ] as const) {
      expect(glyphPaths[name], name).toMatch(dot);
    }
  });
});
