'use client';

import { SearchField, type SearchFieldProps } from './search-field.js';

const keepForm = () => {};

/**
 * A search box that narrows what a component shows. Its text changes only the view, so a read-only
 * scope around it leaves it usable, and it is no value of a form around it, so Enter never submits
 * that form.
 */
export function FilterSearchField(props: Omit<SearchFieldProps, 'isReadOnly' | 'onSubmit'>) {
  return <SearchField {...props} isReadOnly={false} onSubmit={keepForm} />;
}
