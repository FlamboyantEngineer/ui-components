import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** An export entry: a path, or a path per condition. */
export type ManifestExport = string | Record<string, string>;

/** The fields of a package manifest the tests read. A missing map or list reads as empty. */
export interface PackageManifest {
  files: string[];
  bin?: ManifestStrings;
  browserslist: string[];
  scripts: ManifestStrings;
  exports: Record<string, ManifestExport>;
  sideEffects?: boolean | string[];
  dependencies: ManifestStrings;
  devDependencies: ManifestStrings;
  peerDependencies: ManifestStrings;
  peerDependenciesMeta?: Record<string, PeerMeta>;
  private: boolean;
  /** Whether the manifest has a `publishConfig`; the tests read only that. */
  hasPublishConfig: boolean;
}

/** A manifest map of names to text, such as `scripts` or `dependencies`. */
export type ManifestStrings = Record<string, string>;

/** A peer dependency's metadata. */
export interface PeerMeta {
  optional?: boolean;
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- boundary reader: it checks a value parsed from a manifest and returns a typed one
function readStrings(value: unknown, field: string): string[] {
  if (value === undefined) return [];
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return value;
  throw new TypeError(`${field} is not a list of strings`);
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- boundary reader: it checks a value parsed from a manifest and returns a typed one
function readEntries(value: unknown, field: string): [string, unknown][] {
  if (value === undefined) return [];
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new TypeError(`${field} is not an object`);
  return Object.entries(value);
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- boundary reader: it checks a value parsed from a manifest and returns a typed one
function readStringMap(value: unknown, field: string): ManifestStrings {
  const map = new Map<string, string>();
  for (const [key, item] of readEntries(value, field)) {
    if (typeof item !== 'string') throw new TypeError(`${field}.${key} is not a string`);
    map.set(key, item);
  }
  return Object.fromEntries(map);
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- boundary reader: it checks a value parsed from a manifest and returns a typed one
function readExports(value: unknown): Record<string, ManifestExport> {
  const map = new Map<string, ManifestExport>();
  for (const [key, entry] of readEntries(value, 'exports'))
    map.set(key, typeof entry === 'string' ? entry : readStringMap(entry, `exports.${key}`));
  return Object.fromEntries(map);
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- boundary reader: it checks a value parsed from a manifest and returns a typed one
function readPeerMeta(value: unknown): Record<string, PeerMeta> {
  const map = new Map<string, PeerMeta>();
  for (const [name, meta] of readEntries(value, 'peerDependenciesMeta')) {
    const optional = readEntries(meta, `peerDependenciesMeta.${name}`).find(
      ([key]) => key === 'optional',
    )?.[1];
    map.set(name, typeof optional === 'boolean' ? { optional } : {});
  }
  return Object.fromEntries(map);
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- boundary reader: it checks a value parsed from a manifest and returns a typed one
function readSideEffects(value: unknown): boolean | string[] {
  if (typeof value === 'boolean') return value;
  return readStrings(value, 'sideEffects');
}

/** Reads manifest JSON text into the fields the tests check, refusing fields of another type. */
export function parseManifest(text: string): PackageManifest {
  const json = new Map(readEntries(JSON.parse(text), 'The manifest'));
  const manifest: PackageManifest = {
    files: readStrings(json.get('files'), 'files'),
    browserslist: readStrings(json.get('browserslist'), 'browserslist'),
    scripts: readStringMap(json.get('scripts'), 'scripts'),
    exports: readExports(json.get('exports')),
    dependencies: readStringMap(json.get('dependencies'), 'dependencies'),
    devDependencies: readStringMap(json.get('devDependencies'), 'devDependencies'),
    peerDependencies: readStringMap(json.get('peerDependencies'), 'peerDependencies'),
    private: json.get('private') === true,
    hasPublishConfig: json.get('publishConfig') !== undefined,
  };
  if (json.get('bin') !== undefined) manifest.bin = readStringMap(json.get('bin'), 'bin');
  if (json.get('sideEffects') !== undefined)
    manifest.sideEffects = readSideEffects(json.get('sideEffects'));
  if (json.get('peerDependenciesMeta') !== undefined)
    manifest.peerDependenciesMeta = readPeerMeta(json.get('peerDependenciesMeta'));
  return manifest;
}

/** The manifest at `path`, relative to the working directory unless absolute. */
export function readManifest(path = 'package.json'): PackageManifest {
  return parseManifest(readFileSync(resolve(path), 'utf8'));
}
