import type { HtmlNode } from '../src/components/html-markup/sanitize-html.js';

/** The tree as compact markup, to compare structure at a glance. */
export function serializeHtml(nodes: readonly HtmlNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') return node.text;
      const attributes = Object.entries(node.attributes)
        .map(([name, value]) => ` ${name}="${value}"`)
        .join('');
      return `<${node.tag}${attributes}>${serializeHtml(node.children)}</${node.tag}>`;
    })
    .join('');
}
