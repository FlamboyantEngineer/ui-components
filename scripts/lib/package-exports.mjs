// The files each `package.json` export names, checked against a packed file list, so a target the
// build stopped writing or the tarball stopped shipping fails `npm run check:package`.

/** The target paths of one export value: a path, or the paths of its conditions. */
function targetsOf(value) {
  if (typeof value === 'string') return [value];
  return Object.values(value ?? {}).flatMap(targetsOf);
}

/** A target pattern with one `*` as a matcher of packed paths, giving what the star stands for. */
function starMatcher(pattern) {
  const [before, after] = pattern.replace(/^\.\//, '').split('*');
  return (file) =>
    file.length > before.length + after.length && file.startsWith(before) && file.endsWith(after)
      ? file.slice(before.length, file.length - after.length)
      : null;
}

/**
 * Problems with the export map against the packed files: every target of an explicit export is
 * packed; `./*` resolves, for every component folder the tarball ships (`src/components/<name>/
 * index.ts`, nested folders included), to each of its targets; and every other pattern matches at
 * least one packed file.
 * @param {Readonly<Record<string, import('./package-exports.d.mts').ExportValue>>} exportMap
 * @param {ReadonlySet<string>} files
 * @returns {string[]}
 */
export function exportTargetProblems(exportMap, files) {
  const problems = [];
  const folders = [...files].flatMap((file) => {
    const name = /^src\/components\/(.+)\/index\.ts$/.exec(file)?.[1];
    return name === undefined ? [] : [name];
  });
  for (const [entry, value] of Object.entries(exportMap)) {
    for (const target of targetsOf(value)) {
      if (!target.includes('*')) {
        if (!files.has(target.replace(/^\.\//, '')))
          problems.push(`export ${entry} names ${target}, which the tarball does not contain`);
        continue;
      }
      const match = starMatcher(target);
      if (entry === './*') {
        for (const folder of folders) {
          const path = target.replace(/^\.\//, '').replace('*', folder);
          if (!files.has(path)) problems.push(`export ./${folder} names ${path}, which is missing`);
        }
      } else if (![...files].some((file) => match(file) !== null)) {
        problems.push(`export ${entry} matches no file in the tarball (${target})`);
      }
    }
  }
  return problems;
}

/**
 * Explicit package specifiers that can resolve to JavaScript. The installed-package probe
 * resolves their Node conditions before importing.
 * @param {Readonly<Record<string, import('./package-exports.d.mts').ExportValue>>} exportMap
 * @param {string} packageName
 * @returns {string[]}
 */
export function importableEntries(exportMap, packageName) {
  return Object.entries(exportMap)
    .filter(
      ([entry, value]) =>
        !entry.includes('*') && targetsOf(value).some((target) => /\.[cm]?js$/.test(target)),
    )
    .map(([entry]) => (entry === '.' ? packageName : `${packageName}/${entry.slice(2)}`));
}
