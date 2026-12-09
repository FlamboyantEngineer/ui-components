import { type PdfPoint, type PdfRect, toPageRotation } from './page-geometry.js';
import type { PdfDocument, PdfPage, PdfRef } from './pdf-engine.js';

/** Where the reader is sent: a page, and the spot on it in points when there is one. */
export interface PdfTarget {
  pageIndex: number;
  rect: PdfRect | null;
}

/** A looked-up destination positioned for the page's rotation when the lookup finishes. */
type PdfDestination = (rotation: number) => PdfTarget;

interface DestinationDocument {
  document: Pick<PdfDocument, 'getDestination' | 'getPageIndex'>;
  pages: ReadonlyArray<Pick<PdfPage, 'view' | 'rotate'>>;
}

/** A position in a page's user space: points from its bottom-left corner, either one may be unset. */
interface UserSpacePoint {
  x: number | null;
  y: number | null;
}

function isRef(value: unknown): value is PdfRef {
  return typeof value === 'object' && value !== null && 'num' in value && 'gen' in value;
}

function readNumber(destination: readonly unknown[], index: number): number | null {
  const value = destination[index];
  return typeof value === 'number' ? value : null;
}

/** The corner an explicit destination puts at the top left of the view, by its kind. */
function readDestinationPoint(destination: readonly unknown[]): UserSpacePoint {
  const kind = destination[1];
  const name = typeof kind === 'object' && kind !== null && 'name' in kind ? kind.name : null;
  switch (name) {
    case 'XYZ':
      return { x: readNumber(destination, 2), y: readNumber(destination, 3) };
    case 'FitH':
    case 'FitBH':
      return { x: null, y: readNumber(destination, 2) };
    case 'FitV':
    case 'FitBV':
      return { x: readNumber(destination, 2), y: null };
    case 'FitR':
      return { x: readNumber(destination, 2), y: readNumber(destination, 5) };
    default:
      return { x: null, y: null };
  }
}

/** The page an explicit destination's first entry names: a page reference or a page index. */
async function readPageIndex(
  document: DestinationDocument['document'],
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- pdf.js destinations and actions are opaque values handed back to pdf.js.
  target: unknown,
): Promise<number> {
  if (isRef(target)) return document.getPageIndex(target);
  return typeof target === 'number' && Number.isInteger(target) ? target : -1;
}

/**
 * A point in a page's user space as page coordinates: points from the top-left corner of the page
 * as displayed, after its own rotation and the reader's.
 */
export function toDisplayedPoint(
  page: Pick<PdfPage, 'view' | 'rotate'>,
  rotation: number,
  point: { x: number; y: number },
): PdfPoint {
  const [left = 0, bottom = 0, right = 0, top = 0] = page.view;
  const across = point.x - left;
  const down = top - point.y;
  const width = right - left;
  const height = top - bottom;
  switch (toPageRotation(page, rotation)) {
    case 90:
      return { left: height - down, top: across };
    case 180:
      return { left: width - across, top: height - down };
    case 270:
      return { left: down, top: width - across };
    default:
      return { left: across, top: down };
  }
}

/**
 * Looks up a named or explicit destination. Its spot is positioned using the rotation at the
 * time of navigation, since the reader can rotate the page while the lookup is pending.
 */
export async function resolveDestination(
  { document, pages }: DestinationDocument,
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- pdf.js destinations and actions are opaque values handed back to pdf.js.
  destination: unknown,
): Promise<PdfDestination | null> {
  try {
    const explicit =
      typeof destination === 'string' ? await document.getDestination(destination) : destination;
    if (!Array.isArray(explicit)) return null;
    const pageIndex = await readPageIndex(document, explicit[0]);
    const page = pages[pageIndex];
    if (!page) return null;
    const { x, y } = readDestinationPoint(explicit);
    if (x === null && y === null) return () => ({ pageIndex, rect: null });
    const [left = 0, bottom = 0, right = 0, top = 0] = page.view;
    const geometry = { view: [left, bottom, right, top], rotate: page.rotate };
    return (rotation) => {
      const point = toDisplayedPoint(geometry, rotation, { x: x ?? left, y: y ?? top });
      return { pageIndex, rect: { ...point, width: 0, height: 0 } };
    };
  } catch {
    return null;
  }
}
