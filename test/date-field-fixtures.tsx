// Date fields drawn in one locale, so their text does not depend on the machine.

import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { UiProvider } from '../src/core/provider.js';

export function renderInLocale(element: ReactElement) {
  return render(<UiProvider locale="en-US">{element}</UiProvider>);
}
