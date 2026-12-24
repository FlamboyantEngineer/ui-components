import { describe, expect, it } from 'vitest';
import { isAcceptedType } from './is-accepted-type.js';

const photo = { name: 'Harbour.PNG', type: 'image/png' };

describe('isAcceptedType', () => {
  it.each([
    ['.png', true],
    ['.jpg', false],
    [' Image/PNG ', true],
    ['image/*', true],
    ['video/*', false],
    ['*/*', true],
    ['', false],
  ])('UIC-FILE-UPLOAD-2.1 UIC-COMMENT-COMPOSER-3.2 reads the entry %j', (entry, isAccepted) => {
    expect(isAcceptedType(photo, [entry])).toBe(isAccepted);
    expect(isAcceptedType(photo, ['text/csv', entry])).toBe(isAccepted);
  });

  it('UIC-FILE-UPLOAD-2.1 takes a file without a type by its extension or as any file', () => {
    const untyped = { name: 'notes', type: '' };
    expect(isAcceptedType(untyped, ['text/plain', 'text/*', '.txt'])).toBe(false);
    expect(isAcceptedType(untyped, ['*/*'])).toBe(true);
    expect(isAcceptedType({ type: 'text/plain' }, ['.txt'])).toBe(false);
  });
});
