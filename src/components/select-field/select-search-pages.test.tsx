import { fireEvent, screen } from '@testing-library/react';
import { describe } from 'vitest';
import { itPagesSearches } from '../../../test/search-page-cases.js';
import { SelectField } from './select-field.js';

/** Sets the filter text as an input event does (see select-search.test.tsx). */
function search(text: string) {
  // eslint-disable-next-line testing-library/prefer-user-event -- user-event would dispatch a late change on blur, during the popover unmount
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } });
}

describe('SelectField pages of replaced searches', () => {
  itPagesSearches({
    id: 'UIC-SELECT-FIELD-5.4',
    renderField: (loadItems) => (
      <SelectField label="Words" options={[]} loadItems={loadItems} searchDelay={0} />
    ),
    open: (user) => user.click(screen.getByRole('button', { name: /Words$/ })),
    search: (_user, text) => search(text),
  });
});
