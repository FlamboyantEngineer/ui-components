// Relative links between the repository's Markdown files: every linked file exists, and a link to
// a heading of a Markdown file names a heading that file has, by its GitHub anchor.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/**
 * The GitHub anchor of a heading: lower case, punctuation other than hyphens and underscores
 * dropped, and each space a hyphen.
 * @param {string} heading
 * @returns {string}
 */
export function headingAnchor(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/** Preserve line numbers while omitting fenced examples, including shorter fences inside them. */
export function proseLines(text) {
  let fence = '';
  return text.split(/\r?\n/).map((line) => {
    const [, marker = '', rest = ''] = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line) ?? [];
    if (fence) {
      if (marker.startsWith(fence) && !rest.trim()) fence = '';
      return '';
    }
    if (marker && !(marker[0] === '`' && rest.includes('`'))) {
      fence = marker;
      return '';
    }
    return line;
  });
}

/** The anchors of a Markdown file's headings, with a unique suffix for each collision. */
function anchorsOf(file, cache) {
  const cached = cache.get(file);
  if (cached) return cached;
  const anchors = new Set();
  const nextSuffix = new Map();
  for (const line of proseLines(readFileSync(file, 'utf8'))) {
    const heading = /^ {0,3}#{1,6}\s+(.+)$/.exec(line)?.[1];
    if (!heading) continue;
    const base = headingAnchor(heading.replace(/\s+#+\s*$/, ''));
    let anchor = base;
    let suffix = nextSuffix.get(base) ?? 1;
    while (anchors.has(anchor)) anchor = `${base}-${suffix++}`;
    nextSuffix.set(base, suffix);
    anchors.add(anchor);
  }
  cache.set(file, anchors);
  return anchors;
}

/**
 * The broken relative links of Markdown files, as problem messages naming the file and line.
 * @param {string} root the repository root
 * @param {string[]} files full paths of the Markdown files to check
 * @returns {string[]}
 */
export function findBrokenLinks(root, files) {
  const problems = [];
  const anchorCache = new Map();
  for (const file of files) {
    const name = relative(root, file);
    proseLines(readFileSync(file, 'utf8')).forEach((line, index) => {
      for (const [, target = ''] of line.replace(/`[^`]*`/g, '').matchAll(LINK)) {
        if (EXTERNAL.test(target)) continue;
        const [path = '', anchor] = target.split('#');
        const where = `${name}:${index + 1}`;
        let linked;
        let fragment;
        try {
          linked = path === '' ? file : join(dirname(file), decodeURIComponent(path));
          fragment = decodeURIComponent(anchor ?? '');
        } catch {
          problems.push(`${where}: invalid percent encoding in ${target}`);
          continue;
        }
        if (!existsSync(linked)) {
          problems.push(`${where}: links to ${path}, which does not exist`);
          continue;
        }
        if (fragment && linked.endsWith('.md') && !anchorsOf(linked, anchorCache).has(fragment)) {
          problems.push(`${where}: links to #${anchor}, which ${path || name} has no heading for`);
        }
      }
    });
  }
  return problems;
}
