import { describe, expect, it } from 'vitest';
import { capitalizeText } from './capitalize-text.js';

describe('capitalizeText', () => {
  it.each([
    ['yesterday', 'en-US', 'Yesterday'],
    ['il y a 5 minutes', 'fr-FR', 'Il y a 5 minutes'],
    ['istasyon', 'tr', 'İstasyon'],
    ['5 minutes ago', 'en-US', '5 minutes ago'],
    ['', 'en-US', ''],
    // Georgian writes no capital at the start of a sentence.
    ['გუშინ', 'ka', 'გუშინ'],
    // Adlam has capitals outside the basic plane.
    ['𞤢𞤣', 'ff-Adlm', '𞤀𞤣'],
  ])('UIC-RELATIVE-TIME-1.2 writes %s (%s) as %s', (text, locale, capitalized) => {
    expect(capitalizeText(text, locale)).toBe(capitalized);
  });
});
