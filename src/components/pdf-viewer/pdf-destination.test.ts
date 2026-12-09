import { describe, expect, it } from 'vitest';
import { resolveDestination, toDisplayedPoint } from './pdf-destination.js';

const page = { rotate: 0, view: [0, 0, 420, 595] };

function createLoaded(rotation = 0) {
  const pages = [page, page, { ...page, view: [10, 20, 430, 615] }];
  return {
    rotation,
    pages,
    document: {
      getDestination: async (name: string) =>
        name === 'markets' ? [{ num: 2, gen: 0 }, { name: 'XYZ' }, null, 568, null] : null,
      getPageIndex: async (ref: { num: number }) => ref.num,
    },
  };
}

async function resolveTarget(
  loaded: ReturnType<typeof createLoaded>,
  destination: unknown[] | string | null,
) {
  const resolved = await resolveDestination(loaded, destination);
  return resolved?.(loaded.rotation) ?? null;
}

describe('PDF destinations', () => {
  it('UIC-PDF-VIEWER-4.5 places a point of user space on the page as displayed, at every rotation', () => {
    const point = { x: 48, y: 545 };
    expect(toDisplayedPoint(page, 0, point)).toEqual({ left: 48, top: 50 });
    expect(toDisplayedPoint(page, 90, point)).toEqual({ left: 545, top: 48 });
    expect(toDisplayedPoint(page, 180, point)).toEqual({ left: 372, top: 545 });
    expect(toDisplayedPoint(page, -90, point)).toEqual({ left: 50, top: 372 });
    expect(toDisplayedPoint({ ...page, rotate: 90 }, 270, point)).toEqual({ left: 48, top: 50 });
  });

  it('UIC-PDF-VIEWER-4.5 resolves the spot each kind of destination names', async () => {
    const loaded = createLoaded();
    const ref = { num: 1, gen: 0 };
    const at = (dest: unknown[]) => resolveTarget(loaded, dest);
    expect(await at([ref, { name: 'XYZ' }, 48, 545, 2])).toEqual({
      pageIndex: 1,
      rect: { left: 48, top: 50, width: 0, height: 0 },
    });
    expect(await at([ref, { name: 'FitH' }, 495])).toEqual({
      pageIndex: 1,
      rect: { left: 0, top: 100, width: 0, height: 0 },
    });
    expect(await at([ref, { name: 'FitV' }, 30])).toEqual({
      pageIndex: 1,
      rect: { left: 30, top: 0, width: 0, height: 0 },
    });
    expect(await at([ref, { name: 'FitR' }, 40, 100, 200, 300])).toEqual({
      pageIndex: 1,
      rect: { left: 40, top: 295, width: 0, height: 0 },
    });
    expect(await at([ref, { name: 'Fit' }])).toEqual({ pageIndex: 1, rect: null });
    expect(await at([0, { name: 'XYZ' }, null, null, null])).toEqual({ pageIndex: 0, rect: null });
  });

  it('UIC-PDF-VIEWER-4.5 resolves a named destination and refuses unknown ones', async () => {
    const loaded = createLoaded();
    expect(await resolveTarget(loaded, 'markets')).toEqual({
      pageIndex: 2,
      rect: { left: 0, top: 47, width: 0, height: 0 },
    });
    expect(await resolveTarget(createLoaded(90), 'markets')).toEqual({
      pageIndex: 2,
      rect: { left: 548, top: 0, width: 0, height: 0 },
    });
    expect(await resolveTarget(loaded, 'orchards')).toBeNull();
    expect(await resolveTarget(loaded, [{ num: 9, gen: 0 }, { name: 'Fit' }])).toBeNull();
    expect(await resolveTarget(loaded, [1.5, { name: 'Fit' }])).toBeNull();
    expect(await resolveTarget(loaded, null)).toBeNull();
    loaded.document.getPageIndex = () => Promise.reject(new Error('Bad reference'));
    expect(await resolveTarget(loaded, [{ num: 1, gen: 0 }])).toBeNull();
  });

  it('UIC-PDF-VIEWER-4.5 ignores a positioned destination when the engine cannot read page geometry', async () => {
    const loaded = createLoaded();
    loaded.pages[2] = {
      ...page,
      get rotate(): number {
        throw new Error('Unavailable page rotation');
      },
    };
    await expect(resolveTarget(loaded, 'markets')).resolves.toBeNull();
  });
});
