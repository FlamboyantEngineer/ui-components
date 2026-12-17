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
/* The outline of the lab's sections floats at the page's start edge on a wide page, before the
   lab root, and scrolls with the page, so content wider than the window never slides under it and
   nothing else on the page is positioned differently; it sticks under the sticky lab bar
   (--lab-chrome-height). Following an entry scrolls its section title to just under the bar. */
/* No box of its own, so the outline sticks within the whole page rather than an empty container. */
#lab-outline {
  display: contents;
}
[data-lab-outline] {
  display: none;
}
@media (min-width: 960px) {
  #lab-outline:has(> [data-lab-outline]) + #lab-root {
    padding-inline-start: 272px;
  }
  [data-lab-outline] {
    display: block;
    float: inline-start;
    position: sticky;
    top: var(--lab-chrome-height, 0px);
    box-sizing: border-box;
    width: 248px;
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
