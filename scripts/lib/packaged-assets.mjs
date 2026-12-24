// The lab assets the installed package ships (its stylesheets and optional fonts), checked in an
// unpacked package by `npm run check:package` and `npm run check:git-install`.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { relativePosix } from '../../tooling/lib/script.mjs';
import { createFontBundle, FONT_STYLESHEET, fontBundleProblems } from './fonts.mjs';
import {
  REFERENCE_STYLESHEET,
  referenceStylesheetProblems,
  SHADCN_STYLESHEET,
  shadcnStylesheetProblems,
} from './reference-stylesheet.mjs';

/** Every file under `labs/` the package ships. */
export const LAB_ASSETS = new Set([
  REFERENCE_STYLESHEET,
  SHADCN_STYLESHEET,
  FONT_STYLESHEET,
  ...Object.keys(createFontBundle().files),
]);

/** Missing or modified assets in an unpacked package, and lab files it should not hold. */
export function packagedAssetProblems(directory) {
  const problems = fontBundleProblems(directory);
  for (const [file, stylesheetProblems] of Object.entries({
    [REFERENCE_STYLESHEET]: referenceStylesheetProblems,
    [SHADCN_STYLESHEET]: shadcnStylesheetProblems,
  })) {
    const path = join(directory, file);
    if (existsSync(path)) problems.push(...stylesheetProblems(readFileSync(path, 'utf8')));
    else problems.push(`missing ${file}`);
  }
  const labs = join(directory, 'labs');
  if (!existsSync(labs)) return problems;
  for (const entry of readdirSync(labs, { recursive: true, withFileTypes: true })) {
    const file = relativePosix(directory, join(entry.parentPath, entry.name));
    if (entry.isFile() && !LAB_ASSETS.has(file)) problems.push(`must not contain ${file}`);
  }
  return problems;
}
