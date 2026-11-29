/** Generated transcript keys yield to explicit message ids and keys already in use. */
export function takeTranscriptKey(preferred: string, used: Set<string>): string {
  let key = preferred;
  while (used.has(key)) key = `#${key}`;
  used.add(key);
  return key;
}

/** Private positional and repeated-item identities start with #. Escape caller keys in that namespace. */
export function explicitTranscriptKey(key: string): string {
  return key.startsWith('#') ? `#key:${key}` : key;
}
