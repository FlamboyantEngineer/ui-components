import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UiProvider } from '../core/provider.js';
import { FilterNotice, FilterStatus } from './filter-status.js';

describe('FilterStatus', () => {
  it('UIC-MENU-5.1 is empty until a notice shows, says its text and clears as it goes', () => {
    const { rerender } = render(<FilterStatus>Apple</FilterStatus>);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    rerender(
      <FilterStatus>
        <FilterNotice>Nothing grows here</FilterNotice>
      </FilterStatus>,
    );
    expect(status).toHaveTextContent('Nothing grows here');
    rerender(<FilterStatus>Apple</FilterStatus>);
    expect(status).toBeEmptyDOMElement();
  });

  it('UIC-COMMAND-PALETTE-2.5 says the provider words for a node, and nothing for an empty one', () => {
    const { rerender } = render(
      <UiProvider messages={{ noResults: 'Nothing found' }}>
        <FilterStatus>
          <FilterNotice>
            <button type="button">Add it</button>
          </FilterNotice>
        </FilterStatus>
      </UiProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Nothing found');
    rerender(
      <UiProvider messages={{ noResults: 'Nothing found' }}>
        <FilterStatus>
          <FilterNotice>{null}</FilterNotice>
        </FilterStatus>
      </UiProvider>,
    );
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
