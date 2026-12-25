import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { Button } from './button.js';

it('UIC-BUTTON-1.6 draws the hint again only when it changes, not with its button', async () => {
  const user = userEvent.setup();
  const button = (tooltip: string, label: string) => (
    <Button tooltip={tooltip} shortcut="Mod+S">
      {label}
    </Button>
  );
  const { rerender } = render(button('Save every change', 'Save'));
  const same = await countCommits(() => rerender(button('Save every change', 'Save now')));
  expect(screen.getByRole('button')).toHaveTextContent('Save now');
  expect(same.drawn).toHaveProperty('Button');
  expect(same.drawn).not.toHaveProperty('Tooltip');
  await user.tab();
  expect(screen.getByRole('tooltip')).toHaveTextContent('Save every change');
  rerender(button('Save the draft', 'Save now'));
  expect(screen.getByRole('tooltip')).toHaveTextContent('Save the draft');
});
