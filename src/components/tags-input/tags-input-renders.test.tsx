import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { countCommits, expectNotDrawn, totalDrawn } from '../../../test/render-counts.js';
import { TagsInput } from './tags-input.js';

describe('TagsInput render cost', () => {
  it('UIC-TAGS-INPUT-1.1 adds a tag without drawing the tags already there', async () => {
    const user = userEvent.setup();
    const tags = Array.from({ length: 100 }, (_, index) => `tag-${index}`);
    render(<TagsInput label="Labels" defaultValue={tags} />);
    await user.click(screen.getByRole('textbox', { name: 'Labels' }));
    await user.keyboard('fresh');
    const adding = await countCommits(() => user.keyboard('{Enter}'));
    expect(screen.getByRole('row', { name: /fresh/ })).toBeInTheDocument();
    // Every one of the 100 tags drew again before (644 components in all). React Aria's collection
    // still walks its two wrappers per item (444 in all); no tag draws.
    expectNotDrawn(adding, 'Tag');
    expect(totalDrawn(adding)).toBeLessThan(500);
  });
});
