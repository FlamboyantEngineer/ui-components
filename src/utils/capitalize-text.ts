/**
 * Upper-cases the first letter, for text that starts a label or a sentence. Georgian starts none
 * with a capital: Unicode's Georgian capitals only write whole words in capitals.
 */
export function capitalizeText(text: string, locale: string): string {
  return text.replace(/^\p{L}/u, (letter) =>
    /\p{Script=Georgian}/u.test(letter) ? letter : letter.toLocaleUpperCase(locale),
  );
}
