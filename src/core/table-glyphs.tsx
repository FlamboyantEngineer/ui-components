'use client';

// The glyphs of table cells: borders, merging, number formats and the alignment of a cell's content.
// All are drawn for this library in the Heroicons outline style. A cell is a rounded square holding
// two ragged text lines in each of its nine alignments, or the nine-dot alignment chooser.

import { createGlyph } from './glyph-component.js';
import {
  borderBottomStrokes,
  borderLeftStrokes,
  borderNoneStrokes,
  borderOutsideStrokes,
  borderRightStrokes,
  borderTopStrokes,
} from './glyph-strokes.js';

export const borderAllPath =
  'M2.25 19.5h19.5M2.25 4.5h19.5M2.25 4.5v15M21.75 4.5v15M2.25 12h19.5M12 4.5v15';
export const TableBorderAllGlyph = /* @__PURE__ */ createGlyph('table-border-all', borderAllPath);
export const TableBorderBottomGlyph = /* @__PURE__ */ createGlyph(
  'table-border-bottom',
  borderBottomStrokes,
);
export const TableBorderLeftGlyph = /* @__PURE__ */ createGlyph(
  'table-border-left',
  borderLeftStrokes,
);
export const TableBorderNoneGlyph = /* @__PURE__ */ createGlyph(
  'table-border-none',
  borderNoneStrokes,
);
export const TableBorderOutsideGlyph = /* @__PURE__ */ createGlyph(
  'table-border-outside',
  borderOutsideStrokes,
);
export const TableBorderRightGlyph = /* @__PURE__ */ createGlyph(
  'table-border-right',
  borderRightStrokes,
);
export const TableBorderTopGlyph = /* @__PURE__ */ createGlyph(
  'table-border-top',
  borderTopStrokes,
);
export const tableMergePath =
  'M3.4 9.495657h17.2a1.15 1.15 45 0 1 1.15 1.15v2.695744a1.15 1.15 135 0 1 -1.15 1.15H3.4a1.15 1.15 45 0 1 -1.15 -1.15v-2.695744a1.15 1.15 135 0 1 1.15 -1.15zm0 4.995745h7.45a1.15 1.15 45 0 1 1.15 1.15V18.35A1.15 1.15 135 0 1 10.85 19.5H3.4A1.15 1.15 45 0 1 2.25 18.35v-2.708598a1.15 1.15 135 0 1 1.15 -1.15zm9.75 0h7.45a1.15 1.15 45 0 1 1.15 1.15V18.35A1.15 1.15 135 0 1 20.6 19.5H13.15A1.15 1.15 45 0 1 12 18.35v-2.708598a1.15 1.15 135 0 1 1.15 -1.15zM13.15 4.5h7.45a1.15 1.15 45 0 1 1.15 1.15v2.695657a1.15 1.15 135 0 1 -1.15 1.15l-7.45 0A1.15 1.15 45 0 1 12 8.345657V5.65A1.15 1.15 135 0 1 13.15 4.5Zm-9.75 0h7.45A1.15 1.15 45 0 1 12 5.65v2.695657a1.15 1.15 135 0 1 -1.15 1.15l-7.45 0a1.15 1.15 45 0 1 -1.15 -1.15V5.65A1.15 1.15 135 0 1 3.4 4.5Zm0 0h17.2a1.15 1.15 45 0 1 1.15 1.15v12.7A1.15 1.15 135 0 1 20.6 19.5H3.4A1.15 1.15 45 0 1 2.25 18.35V5.65A1.15 1.15 135 0 1 3.4 4.5Z';
export const MergeCellsGlyph = /* @__PURE__ */ createGlyph('merge-cells', tableMergePath);
export const tableUnmergePath =
  'M3.4 9.495657h17.2a1.15 1.15 45 0 1 1.15 1.15v2.695744a1.15 1.15 135 0 1 -1.15 1.15H3.4a1.15 1.15 45 0 1 -1.15 -1.15v-2.695744a1.15 1.15 135 0 1 1.15 -1.15zm0 4.995745h7.45a1.15 1.15 45 0 1 1.15 1.15V18.35A1.15 1.15 135 0 1 10.85 19.5H3.4A1.15 1.15 45 0 1 2.25 18.35v-2.708598a1.15 1.15 135 0 1 1.15 -1.15zm9.75 0h7.45a1.15 1.15 45 0 1 1.15 1.15V18.35A1.15 1.15 135 0 1 20.6 19.5H13.15A1.15 1.15 45 0 1 12 18.35v-2.708598a1.15 1.15 135 0 1 1.15 -1.15zM13.15 4.5h7.45a1.15 1.15 45 0 1 1.15 1.15v2.695657a1.15 1.15 135 0 1 -1.15 1.15l-7.45 0A1.15 1.15 45 0 1 12 8.345657V5.65A1.15 1.15 135 0 1 13.15 4.5Zm-9.75 0h7.45A1.15 1.15 45 0 1 12 5.65v2.695657a1.15 1.15 135 0 1 -1.15 1.15l-7.45 0a1.15 1.15 45 0 1 -1.15 -1.15V5.65A1.15 1.15 135 0 1 3.4 4.5Zm0 0h17.2a1.15 1.15 45 0 1 1.15 1.15v12.7A1.15 1.15 135 0 1 20.6 19.5H3.4A1.15 1.15 45 0 1 2.25 18.35V5.65A1.15 1.15 135 0 1 3.4 4.5ZM3.4 9.495657l7.45 0a1.15 1.15 45 0 1 1.15 1.15l0 2.695744a1.15 1.15 135 0 1 -1.15 1.15H3.4a1.15 1.15 45 0 1 -1.15 -1.15v-2.695744a1.15 1.15 135 0 1 1.15 -1.15zM13.15 9.495657l7.45 0a1.15 1.15 45 0 1 1.15 1.15v2.695744a1.15 1.15 135 0 1 -1.15 1.15h-7.45a1.15 1.15 45 0 1 -1.15 -1.15l0 -2.695744a1.15 1.15 135 0 1 1.15 -1.15z';
export const UnmergeCellsGlyph = /* @__PURE__ */ createGlyph('unmerge-cells', tableUnmergePath);
export const percentPath =
  'M18.75 5.25 5.25 18.75M4.875 7.125a2.25 2.25 0 1 0 4.5 0 2.25 2.25 0 1 0-4.5 0M14.625 16.875a2.25 2.25 0 1 0 4.5 0 2.25 2.25 0 1 0-4.5 0';
export const PercentGlyph = /* @__PURE__ */ createGlyph('percent', percentPath);
export const banknotePath =
  'M2.25 6.75h19.5v10.5H2.25ZM14.25 12a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0ZM5.25 9.75v4.5M18.75 9.75v4.5';
export const CurrencyGlyph = /* @__PURE__ */ createGlyph('currency', banknotePath);
export const scientificNotationPath =
  'M4.5 9.75 6.75 7.5v11.25M9 13.125a2.25 5.625 0 1 0 4.5 0 2.25 5.625 0 1 0-4.5 0M15.75 4.5l4.5 4.5M20.25 4.5l-4.5 4.5';
export const ScientificNotationGlyph = /* @__PURE__ */ createGlyph(
  'scientific-notation',
  scientificNotationPath,
);
export const fractionPath =
  'M4.875 5.25 6.75 3.75v6.75M18 4.5 6 19.5M14.25 15.375a2.25 2.25 0 1 1 3.9 1.5l-3.9 3.375h4.5';
export const FractionGlyph = /* @__PURE__ */ createGlyph('fraction', fractionPath);
export const rulerPath =
  'M7.651 2.348 21.652 16.349l-5.303 5.303L2.348 7.651ZM10.409 5.106 7.757 7.757M12.53 7.227l-1.591 1.591M14.652 9.348 12 12M16.773 11.47l-1.591 1.591M18.894 13.591l-2.651 2.652';
export const UnitGlyph = /* @__PURE__ */ createGlyph('unit', rulerPath);
export const increaseDecimalsPath =
  'M6.75 5.25H18m0 0-2.25-2.25M18 5.25l-2.25 2.25M6.75 15a2.25 3.75 0 1 0 4.5 0 2.25 3.75 0 1 0-4.5 0M14.25 15a2.25 3.75 0 1 0 4.5 0 2.25 3.75 0 1 0-4.5 0M4.8 18.75a.3.3 0 1 1-.6 0 .3.3 0 1 1 .6 0';
export const IncreaseDecimalsGlyph = /* @__PURE__ */ createGlyph(
  'increase-decimals',
  increaseDecimalsPath,
);
export const decreaseDecimalsPath =
  'M18 5.25H6.75m0 0L9 3M6.75 5.25 9 7.5M11.25 15a2.25 3.75 0 1 0 4.5 0 2.25 3.75 0 1 0-4.5 0M9.3 18.75a.3.3 0 1 1-.6 0 .3.3 0 1 1 .6 0';
export const DecreaseDecimalsGlyph = /* @__PURE__ */ createGlyph(
  'decrease-decimals',
  decreaseDecimalsPath,
);
export const cellAlignmentPath =
  'M5.25 3.75h13.5a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5ZM8.25 7.5a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0M12.75 7.5a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0M17.25 7.5a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0M8.25 12a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0M12.75 12a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0M17.25 12a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0M8.25 16.5a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0M12.75 16.5a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0M17.25 16.5a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0';
export const CellAlignmentGlyph = /* @__PURE__ */ createGlyph('cell-alignment', cellAlignmentPath);
export const alignTopLeftPath =
  'M5.25 3.75h13.5a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5ZM6.75 7.5h7.5M6.75 10.5h4.5';
export const AlignTopLeftGlyph = /* @__PURE__ */ createGlyph('align-top-left', alignTopLeftPath);
export const alignTopCenterPath =
  'M5.25 3.75h13.5a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5ZM8.25 7.5h7.5M9.75 10.5h4.5';
export const AlignTopCenterGlyph = /* @__PURE__ */ createGlyph(
  'align-top-center',
  alignTopCenterPath,
);
export const alignTopRightPath =
  'M5.25 3.75h13.5a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5ZM9.75 7.5h7.5M12.75 10.5h4.5';
export const AlignTopRightGlyph = /* @__PURE__ */ createGlyph('align-top-right', alignTopRightPath);
export const alignMiddleLeftPath =
  'M5.25 3.75h13.5a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5ZM6.75 10.5h7.5M6.75 13.5h4.5';
export const AlignMiddleLeftGlyph = /* @__PURE__ */ createGlyph(
  'align-middle-left',
  alignMiddleLeftPath,
);
export const alignMiddleCenterPath =
  'M5.25 3.75h13.5a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5ZM8.25 10.5h7.5M9.75 13.5h4.5';
export const AlignMiddleCenterGlyph = /* @__PURE__ */ createGlyph(
  'align-middle-center',
  alignMiddleCenterPath,
);
export const alignMiddleRightPath =
  'M5.25 3.75h13.5a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5ZM9.75 10.5h7.5M12.75 13.5h4.5';
export const AlignMiddleRightGlyph = /* @__PURE__ */ createGlyph(
  'align-middle-right',
  alignMiddleRightPath,
);
export const alignBottomLeftPath =
  'M5.25 3.75h13.5a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5ZM6.75 13.5h7.5M6.75 16.5h4.5';
export const AlignBottomLeftGlyph = /* @__PURE__ */ createGlyph(
  'align-bottom-left',
  alignBottomLeftPath,
);
export const alignBottomCenterPath =
  'M5.25 3.75h13.5a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5ZM8.25 13.5h7.5M9.75 16.5h4.5';
export const AlignBottomCenterGlyph = /* @__PURE__ */ createGlyph(
  'align-bottom-center',
  alignBottomCenterPath,
);
export const alignBottomRightPath =
  'M5.25 3.75h13.5a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5ZM9.75 13.5h7.5M12.75 16.5h4.5';
export const AlignBottomRightGlyph = /* @__PURE__ */ createGlyph(
  'align-bottom-right',
  alignBottomRightPath,
);
export const wrapTextPath =
  'M3.75 6h16.5M3.75 12h12.75a3 3 0 1 1 0 6H12m0 0 2.25-2.25M12 18l2.25 2.25M3.75 18h4.5';
export const WrapTextGlyph = /* @__PURE__ */ createGlyph('wrap-text', wrapTextPath);
