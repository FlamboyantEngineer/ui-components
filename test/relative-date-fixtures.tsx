// Relative date fields drawn in one locale at one moment.

import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { UiProvider } from '../src/core/provider.js';

/** Half past ten on Saturday, May 23, 2026, wherever the test runs. */
export const getNow = () => new Date(2026, 4, 23, 10, 30, 0);

export function renderInLocale(element: ReactElement) {
  return render(
    <UiProvider locale="en-US" getNow={getNow}>
      {element}
    </UiProvider>,
  );
}
