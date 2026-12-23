/** Characters compared at once, which the engine does far faster than one at a time. */
const block = 1024;

/** The lengths of the text two strings share at their start and, apart from that, at their end. */
export function measureCommonEnds(before: string, after: string) {
  const shorter = Math.min(before.length, after.length);
  let prefix = 0;
  while (
    prefix + block <= shorter &&
    before.slice(prefix, prefix + block) === after.slice(prefix, prefix + block)
  )
    prefix += block;
  while (prefix < shorter && before.charCodeAt(prefix) === after.charCodeAt(prefix)) prefix += 1;
  const left = shorter - prefix;
  let suffix = 0;
  while (
    suffix + block <= left &&
    before.slice(before.length - suffix - block, before.length - suffix) ===
      after.slice(after.length - suffix - block, after.length - suffix)
  )
    suffix += block;
  while (
    suffix < left &&
    before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)
  )
    suffix += 1;
  return { prefix, suffix };
}
