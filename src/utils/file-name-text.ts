/**
 * Control characters, and the characters that turn or isolate the direction of the text after them
 * (U+202A to U+202E, U+2066 to U+2069).
 */
// eslint-disable-next-line no-control-regex -- control characters are what this removes
const hiddenCharacters = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

/**
 * A file's name as it is shown and spoken. A name comes from whoever made the file, and a direction
 * override in it can draw `report_exe.pdf` for a program, so those characters are left out. Draw it
 * in a `bdi`, so a name in another direction leaves the text beside it alone. The name a download
 * or a callback gets stays as it was given.
 */
export function fileNameText(name: string): string {
  return name.replaceAll(hiddenCharacters, '');
}
