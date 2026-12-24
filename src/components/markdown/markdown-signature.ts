import type { MarkdownBlock, MarkdownListItem, MarkdownTable } from './markdown-nodes.js';

/** Closes the fields of an object or an array in a signature. */
const closing = Symbol('closing');

/**
 * A string that differs whenever the node (or list of nodes) or any node below it differs, built without recursive
 * calls so a deeply nested block cannot overflow the stack.
 */
// oxlint-disable-next-line quality/no-object-parameters -- signs any markdown node by walking its own entries
export function signMarkdownNode(node: object): string {
  const parts: string[] = [];
  const pending: unknown[] = [node];
  while (pending.length > 0) {
    const value = pending.pop();
    if (value === closing) {
      parts.push(')');
    } else if (typeof value === 'object' && value !== null) {
      const fields = Array.isArray(value) ? value : Object.entries(value).flat();
      parts.push('(');
      pending.push(closing);
      for (let index = fields.length - 1; index >= 0; index -= 1) pending.push(fields[index]);
    } else {
      parts.push(`${JSON.stringify(value) ?? 'null'},`);
    }
  }
  return parts.join('');
}

/**
 * Whether a block, or an item or row of one, holds a link to a `#fragment`, the only nodes that
 * read the heading ids.
 */
export function holdsFragmentLink(
  part: MarkdownBlock | MarkdownListItem | MarkdownTable['header'],
): boolean {
  const pending: unknown[] = [part];
  while (pending.length > 0) {
    const value = pending.pop();
    if (typeof value !== 'object' || value === null) continue;
    if ('type' in value && value.type === 'link' && 'href' in value) {
      if (typeof value.href === 'string' && value.href.startsWith('#')) return true;
    }
    for (const field of Array.isArray(value) ? value : Object.values(value)) pending.push(field);
  }
  return false;
}
