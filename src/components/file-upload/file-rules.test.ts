import { describe, expect, it } from 'vitest';
import {
  canAcceptDrag,
  type DraggedItem,
  type FilePartition,
  type FileRules,
  partitionFiles,
} from './file-rules.js';

function file(name: string, type: string, size = 10): File {
  return new File(['x'.repeat(size)], name, { type });
}

/** Partitions files offered to an upload that stays open and already lists `held` files. */
function offer(files: File[], rules: FileRules, held = 0) {
  const readRemaining = () => (rules.maxFiles ?? Infinity) - held;
  return partitionFiles(files, rules, { isCurrent: () => true, readRemaining, report: () => {} });
}

/** Partitions files with rules that answer at once. */
function sort(files: File[], rules: FileRules, held = 0): FilePartition {
  const result = offer(files, rules, held);
  if (result instanceof Promise) throw new Error('answered later');
  return result;
}

const unique = (candidate: File, accepted: readonly File[]) =>
  accepted.some(({ name }) => name === candidate.name) ? 'Already chosen.' : null;

const failOnBroken = (candidate: File) => {
  if (candidate.name === 'broken.txt') throw new Error('Check failed');
  return null;
};

const checkInTurn = (candidate: File) => {
  if (candidate.name === 'a.txt') return Promise.resolve(null);
  if (candidate.name === 'b.txt') throw new Error('Check failed');
  return null;
};

describe('partitionFiles', () => {
  it('UIC-FILE-UPLOAD-2.1 accepts files by extension, exact type or type family, ignoring case', () => {
    const report = file('Report.PDF', 'application/pdf');
    const photo = file('photo.jpg', 'image/JPEG');
    const icon = file('icon.png', 'image/png');
    const notes = file('notes.txt', 'text/plain');
    const result = sort([report, photo, icon, notes], {
      acceptedFileTypes: ['.pdf', 'image/*', ' ', 'text/csv'],
    });
    expect(result.accepted).toEqual([report, photo, icon]);
    expect(result.rejections).toEqual([{ file: notes, reason: 'type' }]);
    expect(sort([notes], { acceptedFileTypes: ['IMAGE/PNG', 'TEXT/PLAIN'] }).accepted).toEqual([
      notes,
    ]);
  });

  it('UIC-FILE-UPLOAD-2.1 accepts any type without a list', () => {
    const notes = file('notes.txt', 'text/plain');
    expect(sort([notes], {}).accepted).toEqual([notes]);
    expect(sort([notes], { acceptedFileTypes: [] }).accepted).toEqual([notes]);
  });

  it('UIC-FILE-UPLOAD-2.2 refuses files larger than the size limit, after the type check', () => {
    const small = file('small.png', 'image/png', 5);
    const exact = file('exact.png', 'image/png', 8);
    const large = file('large.png', 'image/png', 9);
    const wrong = file('large.txt', 'text/plain', 9);
    const result = sort([small, exact, large, wrong], {
      acceptedFileTypes: ['image/*'],
      maxSize: 8,
    });
    expect(result.accepted).toEqual([small, exact]);
    expect(result.rejections).toEqual([
      { file: large, reason: 'size' },
      { file: wrong, reason: 'type' },
    ]);
    expect(sort([large], { maxSize: 0 }).accepted).toEqual([large]);
  });

  it('UIC-FILE-UPLOAD-2.5 refuses files smaller than the minimum size', () => {
    const empty = file('empty.txt', 'text/plain', 0);
    const enough = file('enough.txt', 'text/plain', 4);
    expect(sort([empty, enough], { minSize: 4 }).rejections).toEqual([
      { file: empty, reason: 'min-size' },
    ]);
  });

  it('UIC-FILE-UPLOAD-2.6 refuses files past the count limit, counting the listed ones', () => {
    const a = file('a.txt', 'text/plain');
    const b = file('b.txt', 'text/plain');
    const c = file('c.txt', 'text/plain');
    const result = sort([a, b, c], { maxFiles: 3, maxSize: 20 }, 1);
    expect(result.accepted).toEqual([a, b]);
    expect(result.rejections).toEqual([{ file: c, reason: 'count' }]);
    const big = file('big.txt', 'text/plain', 30);
    expect(sort([big, c], { maxFiles: 1, maxSize: 20 }).accepted).toEqual([c]);
  });

  it('UIC-FILE-UPLOAD-2.7 refuses files the caller check rejects, given the files accepted before', () => {
    const a = file('a.txt', 'text/plain');
    const b = file('b.txt', 'text/plain');
    const again = file('a.txt', 'text/plain');
    const result = sort([a, b, again], { validateFile: unique, maxFiles: 2 });
    expect(result.accepted).toEqual([a, b]);
    expect(result.rejections).toEqual([
      { file: again, reason: 'invalid', message: 'Already chosen.' },
    ]);
  });

  it('UIC-FILE-UPLOAD-2.7 waits for a caller check that answers later', async () => {
    const a = file('a.png', 'image/png');
    const b = file('b.png', 'image/png');
    const result = offer([a, b], {
      validateFile: async (candidate) => (candidate.name === 'b.png' ? 'Too narrow.' : null),
    });
    expect(result).toBeInstanceOf(Promise);
    expect(await result).toEqual({
      accepted: [a],
      rejections: [{ file: b, reason: 'invalid', message: 'Too narrow.' }],
    });
  });

  it('UIC-FILE-UPLOAD-2.7 refuses as unchecked a file whose caller check throws, and sorts the rest', () => {
    const broken = file('broken.txt', 'text/plain');
    const fine = file('fine.txt', 'text/plain');
    expect(sort([broken, fine], { validateFile: failOnBroken })).toEqual({
      accepted: [fine],
      rejections: [{ file: broken, reason: 'unchecked' }],
    });
  });

  it('UIC-FILE-UPLOAD-2.7 resolves when a caller check throws after one that answered later', async () => {
    const a = file('a.txt', 'text/plain');
    const b = file('b.txt', 'text/plain');
    const c = file('c.txt', 'text/plain');
    const result = offer([a, b, c], { validateFile: checkInTurn, maxFiles: 2 });
    expect(result).toBeInstanceOf(Promise);
    await expect(result).resolves.toEqual({
      accepted: [a, c],
      rejections: [{ file: b, reason: 'unchecked' }],
    });
  });
});

const accepts = (items: DraggedItem[], rules: FileRules, held = 0) =>
  canAcceptDrag(items, rules, { held, behavior: 'all' });

describe('canAcceptDrag', () => {
  const png = { kind: 'file', type: 'image/png' };
  const text = { kind: 'file', type: 'text/plain' };
  it('UIC-FILE-UPLOAD-2.8 judges a drag by its count and MIME types', () => {
    expect(accepts([png, text], {})).toBe(true);
    expect(accepts([png], { acceptedFileTypes: ['image/*'] })).toBe(true);
    expect(accepts([png, text], { acceptedFileTypes: ['image/*'] })).toBe(false);
    expect(accepts([text], { acceptedFileTypes: ['image/*', '.txt'] })).toBe(true);
    expect(accepts([{ kind: 'file', type: '' }], { acceptedFileTypes: ['image/*'] })).toBe(true);
    expect(accepts([png, png], { maxFiles: 2 }, 1)).toBe(false);
    expect(accepts([png, { kind: 'string', type: 'text/plain' }], { maxFiles: 1 })).toBe(true);
  });
});
