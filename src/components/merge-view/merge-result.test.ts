import { describe, expect, it } from 'vitest';
import { getMergeViewResult } from './merge-result.js';

const markers = { ours: 'Ours', theirs: 'Theirs' };

describe('merge view result', () => {
  it('UIC-MERGE-VIEW-2.5 reports a merge that needs no action before any change', () => {
    expect(
      getMergeViewResult({
        base: 'flour\nsugar\nsalt\n',
        ours: 'flour\nbrown sugar\nsalt\n',
        theirs: 'flour\nsugar\nsea salt\n',
        markers,
      }),
    ).toEqual({ text: 'flour\nbrown sugar\nsea salt\n', resolutions: [], unresolved: 0 });
  });

  it('UIC-MERGE-VIEW-2.5 reports each conflict unresolved, between markers, before any change', () => {
    expect(
      getMergeViewResult({ base: 'milk', ours: 'oat milk', theirs: 'cream', markers }),
    ).toEqual({
      text: '<<<<<<< Ours\noat milk\n=======\ncream\n>>>>>>> Theirs',
      resolutions: [{ resolution: 'unresolved' }],
      unresolved: 1,
    });
  });

  it('UIC-MERGE-VIEW-2.5 reads the merged text for the resolutions a view reported', () => {
    const texts = {
      base: 'flour\nmilk\nsalt\nbake\n',
      ours: 'flour\noat milk\nsalt\nbake\n',
      theirs: 'flour\ncream\nsalt\nbake hot',
      markers,
    };
    const resolutions = [{ resolution: 'theirs' }] as const;
    const taken = getMergeViewResult({ ...texts, resolutions });
    expect(taken).toEqual({ text: 'flour\ncream\nsalt\nbake hot', resolutions, unresolved: 0 });
    // The host's list, and an extra entry left out as `resolutions` does.
    expect(taken.resolutions).toBe(resolutions);
    expect(
      getMergeViewResult({
        ...texts,
        resolutions: [{ resolution: 'edited', text: 'whole milk' }, { resolution: 'ours' }],
      }),
    ).toEqual({
      text: 'flour\nwhole milk\nsalt\nbake hot',
      resolutions: [{ resolution: 'edited', text: 'whole milk' }],
      unresolved: 0,
    });
  });

  it('UIC-MERGE-VIEW-2.5 keeps the empty line a taken side holds', () => {
    const result = getMergeViewResult({
      base: 'a\nX\nb',
      ours: 'a\n\nb',
      theirs: 'a\nY\nb',
      markers,
      resolutions: [{ resolution: 'ours' }],
    });
    expect(result.text).toBe('a\n\nb');
  });

  it('UIC-MERGE-VIEW-2.5 writes the line breaks our text uses', () => {
    const result = getMergeViewResult({
      base: 'flour\r\nsugar\r\nsalt\r\n',
      ours: 'flour\r\nbrown sugar\r\nsalt\r\n',
      theirs: 'flour\r\nsugar\r\nsea salt\r\n',
      markers,
    });
    expect(result.text).toBe('flour\r\nbrown sugar\r\nsea salt\r\n');
  });
});
