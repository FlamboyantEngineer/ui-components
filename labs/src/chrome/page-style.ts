// The lab page's own layout: the page padding and the state matrix grid. It belongs to the labs,
// not to the reference stylesheet the package ships, so it applies whichever stylesheet is chosen
// and falls back to the text color where the stylesheet defines no reference tokens.

const pageStyleId = 'ui-lab-page-style';

const pageStyle = `
body {
  margin: 0;
}
#lab-root,
#lab-index {
  padding: 16px 24px 48px;
}
/* The outline of the lab's sections (an aside after the lab root) runs down the page's start edge
   on a wide page and scrolls with the page, so content wider than the window never slides under it;
   its list sticks under the sticky lab bar (--lab-chrome-height). Following an entry scrolls its
   section title to just under the bar. */
[data-lab-outline] {
  display: none;
}
@media (min-width: 960px) {
  body:has(> [data-lab-outline]) {
    position: relative;
  }
  body:has(> [data-lab-outline]) > #lab-root {
    padding-inline-start: 272px;
  }
  [data-lab-outline] {
    display: block;
    position: absolute;
    inset-block: var(--lab-chrome-height, 0px) 0;
    inset-inline-start: 0;
    width: 248px;
  }
  [data-lab-outline] > nav {
    position: sticky;
    top: var(--lab-chrome-height, 0px);
    box-sizing: border-box;
    max-height: calc(100vh - var(--lab-chrome-height, 0px));
    padding: 16px 8px 16px 16px;
    overflow: auto;
  }
}
#lab-root [data-lab-section] > h2 {
  scroll-margin-top: calc(var(--lab-chrome-height, 0px) + 8px);
}
#lab-root table[data-lab-matrix] {
  border-collapse: collapse;
}
#lab-root table[data-lab-matrix] > * > tr > :is(th, td) {
  border: 1px solid var(--ref-border, color-mix(in srgb, currentColor 25%, transparent));
  text-align: start;
  vertical-align: middle;
}
#lab-root table[data-lab-matrix] > * > tr > th {
  color: var(--ref-muted, inherit);
  font-weight: 500;
}
/* Size samples compare control boxes without the field's reserved feedback row. */
[data-lab-control-sample] .ui-field__message:empty {
  min-height: 0;
  margin-top: 0;
}
`;

/**
 * Adds the lab page style, with the lab fonts, to the head once, and marks the root so the reference stylesheet draws
 * its document base (type, text color, canvas and color scheme) on the lab page.
 */
export function applyPageStyle(doc: Document = document): void {
  doc.documentElement.toggleAttribute('data-reference-document', true);
  if (doc.getElementById(pageStyleId)) return;
  const fonts = doc.createElement('link');
  fonts.id = 'ui-lab-fonts';
  fonts.rel = 'stylesheet';
  fonts.href = 'build/fonts.css';
  doc.head.prepend(fonts);
  const style = doc.createElement('style');
  style.id = pageStyleId;
  style.textContent = pageStyle;
  doc.head.prepend(style);
}
