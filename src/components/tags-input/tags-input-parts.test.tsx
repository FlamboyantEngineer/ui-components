import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { countCommits, expectNotDrawn } from '../../../test/render-counts.js';
import { TagsInput } from './tags-input.js';

describe('TagsInputControl', () => {
  it('UIC-TAGS-INPUT-2.3 does not render the tags again as the reader types', async () => {
    const user = userEvent.setup();
    const tags = Array.from({ length: 40 }, (_, index) => `tag-${index}`);
    render(<TagsInput label="Labels" defaultValue={tags} />);
    const input = screen.getByRole('textbox', { name: 'Labels' });
    await user.click(input);
    const typing = await countCommits(() => user.keyboard('abc'));
    expect(input).toHaveValue('abc');
    expectNotDrawn(typing, 'Tag');
    const adding = await countCommits(() => user.keyboard('{Enter}'));
    expect(screen.getAllByRole('row')).toHaveLength(41);
    expect(adding.mounted.Tag).toBe(1);
  });
});
