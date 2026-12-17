// Host glyphs for the editors a sample record opens in, drawn by the lab as its own SVGs, the way a
// host passes its own icons to a reference's links.

/** A canvas with two connected boxes: the diagram editor. */
export const diagramEditorGlyph = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
    <rect x="3" y="4" width="7" height="5" rx="1" />
    <rect x="14" y="15" width="7" height="5" rx="1" />
    <path d="M6.5 9v4.5a1.5 1.5 0 0 0 1.5 1.5h6" strokeLinecap="round" />
  </svg>
);

/** Lines of text under a pencil: the text editor. */
export const textEditorGlyph = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
    <path d="M4 6h10M4 10h8M4 14h5M4 18h4" strokeLinecap="round" />
    <path d="m13 19 1-3.5 5.5-5.5 2.5 2.5-5.5 5.5z" strokeLinejoin="round" />
  </svg>
);
