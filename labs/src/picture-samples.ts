// Inline pictures that show things rather than people, so the labs make no network request.

/** A small square thumbnail in one color, as a data URL. */
export function swatch(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="${color}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const pearDrawing =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M24 6c-2 0-3 2-3 4-6 3-11 12-11 20 0 7 6 12 14 12s14-5 14-12c0-8-5-17-11-20 0-2-1-4-3-4Z" fill="#9bbb59"/></svg>',
  );
