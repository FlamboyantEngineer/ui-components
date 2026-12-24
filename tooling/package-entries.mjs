import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { relativePosix } from './lib/script.mjs';

/**
 * The target paths of one export value: a path, or the paths of its conditions.
 * @param {unknown} value
 * @returns {string[]}
 */
export function exportTargets(value) {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(exportTargets) : [];
}

/**
 * Finds source or declaration paths for the JavaScript entries a package exports. A package
 * wildcard can substitute an entire nested path; repeated wildcards in a target use the same path.
 * @param {string} root
 * @param {string} directory the source or declaration directory
 * @param {string[]} paths candidate file paths under `directory`
 * @param {'source' | 'declaration'} kind
 */
export function findPackageEntries(root, directory, paths, kind) {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const extension = kind === 'source' ? String.raw`\.tsx?` : String.raw`\.d\.ts`;
  const patterns = new Set();
  for (const target of exportTargets(manifest.exports)) {
    const path = /^\.\/dist\/(.+)\.(?:d\.ts|js)$/.exec(target)?.[1];
    if (!path) continue;
    const escaped = path
      .split('*')
      .map((part) => part.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`))
      .reduce(
        (pattern, part, index) => `${pattern}${index === 1 ? '(.*)' : String.raw`\1`}${part}`,
      );
    patterns.add(`^${escaped}${extension}$`);
  }
  const matchers = [...patterns].map((pattern) => new RegExp(pattern));
  return paths.filter((path) => {
    const relative = relativePosix(directory, path);
    return matchers.some((matcher) => matcher.test(relative));
  });
}
