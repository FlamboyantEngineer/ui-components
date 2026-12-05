// Clipboard and drag data for tests: jsdom has no DataTransfer, so components read this stand-in.

/** What a transfer carries: files, and text by format (`text/plain`, `text/html`, …). */
export interface TransferContents {
  files?: readonly File[];
  data?: Readonly<Record<string, string>>;
}

/**
 * A native data transfer carrying files and text, as a paste or a drop reads it. `getData('text')`
 * reads `text/plain`, as browsers do.
 */
export function dataTransfer({ files = [], data = {} }: TransferContents): DataTransfer {
  const transfer = {
    types: [...(files.length > 0 ? ['Files'] : []), ...Object.keys(data)],
    files: [...files],
    items: files.map((entry) => ({ kind: 'file', type: entry.type, getAsFile: () => entry })),
    dropEffect: 'none',
    effectAllowed: 'all',
    getData: (type: string) => data[type === 'text' ? 'text/plain' : type] ?? '',
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, quality/no-chained-type-assertions -- jsdom has no DataTransfer; the stand-in holds every field the components read (types, files, items, getData)
  return transfer as unknown as DataTransfer;
}

/** A clipboard holding plain text, as a paste delivers it. */
export function pastedText(text: string): DataTransfer {
  return dataTransfer({ data: { 'text/plain': text } });
}
