import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { StepListEditor, type StepListEditorColumn } from './step-list-editor.js';

const columns: StepListEditorColumn[] = [
  { id: 'action', label: 'Action' },
  { id: 'data', label: 'Data' },
  { id: 'expected', label: 'Expected result' },
];

const forty = Array.from({ length: 40 }, (_, index) => ({
  id: `step-${index + 1}`,
  values: { action: `Do ${index + 1}`, data: '', expected: `Result ${index + 1}` },
}));

describe('StepListEditor rendering (UIC-STEP-LIST-EDITOR-1.5)', () => {
  // Drawing forty steps of fields and drag handles in jsdom is slow on a busy machine.
  it('draws only the edited step again on a keystroke', { timeout: 15_000 }, async () => {
    const user = userEvent.setup();
    render(<StepListEditor aria-label="Procedure" columns={columns} defaultValue={forty} />);
    const field = screen.getAllByRole('textbox', { name: 'Data' })[19];
    if (!field) throw new Error('The twentieth step has no data field.');
    await user.click(field);
    // The first key turns the page's interaction modality to the keyboard, which every drag
    // handle hears once; the keys after it are the typing cost.
    await user.keyboard('w');
    const counts = await countCommits(() => user.keyboard('x'));
    expect(field).toHaveValue('wx');
    expect(counts.drawn.StepRow).toBe(1);
  });
});
