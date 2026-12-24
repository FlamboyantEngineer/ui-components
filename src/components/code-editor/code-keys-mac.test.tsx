import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { CodeEditor } from './code-editor.js';

// The browser reports macOS before anything detects the platform, which is detected once per page.
Object.defineProperty(navigator, 'platform', { value: 'MacIntel', configurable: true });

function Editor() {
  const [value, setValue] = useState('');
  return (
    <CodeEditor
      variant="surface"
      aria-label="Source"
      value={value}
      onChange={setValue}
      autoCloseBrackets
    />
  );
}

it('UIC-CODE-EDITOR-6.4 pairs brackets typed with Option on a Mac', async () => {
  const user = userEvent.setup();
  render(<Editor />);
  const input = screen.getByRole('textbox', { name: 'Source' });
  await user.click(input);
  await user.keyboard('{Alt>}[[{/Alt}');
  expect(input).toHaveValue('[]');
});
