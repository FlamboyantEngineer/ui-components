// Names accepted file types as kinds a reader knows: `CSV, PDF` and `images` rather than MIME types.

import type { TextOfModules } from '../../core/strings.js';
import type { commonStrings, contentStrings, fieldStrings } from '../../core/strings/index.js';

/** MIME types whose subtype does not read as the short name readers know. */
const knownTypes = new Map<string, string>([
  ['application/msword', 'DOC'],
  ['application/vnd.ms-excel', 'XLS'],
  ['application/vnd.ms-powerpoint', 'PPT'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'DOCX'],
  ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'XLSX'],
  ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'PPTX'],
  ['application/vnd.oasis.opendocument.text', 'ODT'],
  ['application/vnd.oasis.opendocument.spreadsheet', 'ODS'],
  ['application/x-zip-compressed', 'ZIP'],
  ['image/svg+xml', 'SVG'],
  ['text/plain', 'TXT'],
  ['text/markdown', 'MD'],
]);

/** A subtype short and plain enough to read as a name: `csv`, `pdf`, `x-tar`. */
const plainSubtype = /^(?:x-)?([a-z0-9]{2,5})$/;

/** One accepted type as a reader's kind: `.pdf` and `application/pdf` read `PDF`. */
function nameFileKind(
  entry: string,
  strings: TextOfModules<[typeof commonStrings, typeof contentStrings, typeof fieldStrings]>,
): string {
  const type = entry.trim().toLowerCase();
  if (type.startsWith('.')) return type.slice(1).toUpperCase();
  const [family = '', subtype = ''] = type.split('/');
  if (subtype === '*') return strings.fileKindFamily(family);
  const known = knownTypes.get(type) ?? plainSubtype.exec(subtype)?.[1]?.toUpperCase();
  return known ?? entry.trim();
}

/** The accepted types as distinct kinds, in order, for the default description; none for any file. */
export function nameFileKinds(
  types: readonly string[] | undefined,
  strings: TextOfModules<[typeof commonStrings, typeof contentStrings, typeof fieldStrings]>,
): string {
  const entries = (types ?? []).map((type) => type.trim()).filter(Boolean);
  if (entries.includes('*/*')) return '';
  const kinds = new Set(entries.map((type) => nameFileKind(type, strings)));
  return strings.itemList([...kinds], 'or');
}
