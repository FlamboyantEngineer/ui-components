// Tables in pasted HTML, for a schema that has none (UIC-RICH-TEXT-EDITOR-2.4).

import type { Schema } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { getOwnerWindow } from '../../utils/owner-window.js';

/** The elements that start a line of their own, whose text would run into its neighbours'. */
const blockTags = 'address,article,blockquote,br,dd,div,dl,dt,h1,h2,h3,h4,h5,h6,hr,li,ol,p,pre,ul';

const tableTags = /\b(table|tr|td|th)\b/;

/** Whether the schema reads tables itself. */
function readsTables(schema: Schema): boolean {
  return Object.values(schema.nodes).some((type) =>
    type.spec.parseDOM?.some((rule) => 'tag' in rule && tableTags.test(rule.tag ?? '')),
  );
}

/** Moves a cell's content into `line`, its blocks and line breaks run on with a space between. */
function appendCell(line: HTMLElement, cell: Element) {
  for (const block of cell.querySelectorAll(blockTags)) {
    block.replaceWith(' ', ...block.childNodes, ' ');
  }
  line.append(...cell.childNodes);
}

/** The row as one paragraph, its cells apart by a tab, as the plain text of a copied table has them. */
function toLine(row: Element): HTMLElement {
  const document = row.ownerDocument;
  const line = document.createElement('p');
  const cells = [...row.children].filter((child) => child.matches('td, th'));
  cells.forEach((cell, index) => {
    if (index > 0) {
      const tab = document.createElement('span');
      // The parser keeps white space only where the element asks for it.
      // eslint-disable-next-line ui/no-static-inline-style -- read by the parser, never drawn
      tab.style.whiteSpace = 'pre';
      tab.textContent = '\t';
      line.append(tab);
    }
    appendCell(line, cell);
  });
  return line;
}

/**
 * Pasted HTML with each table as one paragraph per row, for a schema without tables, whose parser
 * would skip the unknown tags and run the cells together. Other HTML, and any for a schema with
 * tables, stays as it is. An editor's `transformPastedHTML`.
 */
export function splitPastedTables(html: string, view: EditorView): string {
  if (!/<t[rdh]\b/i.test(html) || readsTables(view.state.schema)) return html;
  // Rows copied without their table are read only inside one.
  const source = /<table\b/i.test(html) ? html : `<table>${html}</table>`;
  const Parser = getOwnerWindow(view.dom).DOMParser;
  const document = new Parser().parseFromString(source, 'text/html');
  // Inner tables first, so an outer cell finds paragraphs in their place.
  for (const table of [...document.querySelectorAll('table')].toReversed()) {
    const captions = [...table.children].filter((child) => child.matches('caption'));
    const lines = captions.map((caption) => {
      const line = document.createElement('p');
      appendCell(line, caption);
      return line;
    });
    table.replaceWith(...lines, ...[...table.querySelectorAll('tr')].map(toLine));
  }
  return document.body.innerHTML;
}
