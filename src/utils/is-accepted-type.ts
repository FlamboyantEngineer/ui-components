/**
 * Whether a file is of a type the entries of an `accept` list take, ignoring case: an extension
 * (`.pdf`), a MIME type (`image/png`), a MIME family (a subtype of `*`), or any file for a family
 * of `*` too.
 */
export function isAcceptedType(
  file: { name?: string | undefined; type: string },
  entries: readonly string[],
): boolean {
  const type = file.type.toLowerCase();
  return entries.some((text) => {
    const entry = text.trim().toLowerCase();
    if (!entry) return false;
    if (entry === '*/*') return true;
    if (entry.startsWith('.')) return file.name?.toLowerCase().endsWith(entry) ?? false;
    if (entry.endsWith('/*')) return type.startsWith(entry.slice(0, -1));
    return type === entry;
  });
}
