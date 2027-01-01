import { describe, expect, it } from 'vitest';
import { fileNameText } from './file-name-text.js';

describe('fileNameText', () => {
  it.each([
    ['report_\u202Efdp.exe', 'report_fdp.exe'],
    ['\u2067notes\u2069\u0000\n.txt', 'notes.txt'],
    ['a\u0085b\u009B.pdf', 'ab.pdf'],
    ['תקציר 2026.pdf', 'תקציר 2026.pdf'],
  ])('UIC-ATTACHMENT-1.3 writes %j as %j', (name, text) => {
    expect(fileNameText(name)).toBe(text);
  });
});
