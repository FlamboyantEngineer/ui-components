import { expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { createUnsavedChangesStore } from './unsaved-changes-store.js';

it('UIC-UNSAVED-CHANGES-GUARD-2.7 UIC-UNSAVED-CHANGES-GUARD-3.1 captures nested editors before a parent action starts', async () => {
  const store = createUnsavedChangesStore();
  const nested = createUnsavedChangesStore();
  const first = deferred();
  const later = vi.fn();
  store.set('first', { isDirty: true, labels: [], onDiscard: () => first.promise });
  nested.set('existing', { isDirty: true, labels: [] });
  store.set('group', { isDirty: true, labels: [], nested });
  const confirmation = store.prepareDiscard();
  const pending = confirmation.run();
  nested.set('late', { isDirty: true, labels: [], onDiscard: later });
  store.delete('first');
  first.resolve();
  await pending;
  expect(later).not.toHaveBeenCalled();
  expect(confirmation.isCovered()).toBe(false);
  await store.prepareDiscard().run();
  expect(later).toHaveBeenCalledTimes(1);
});

it('UIC-UNSAVED-CHANGES-GUARD-2.7 skips unrelated registrations on a clean update', () => {
  const store = createUnsavedChangesStore();
  const read = vi.fn(() => false);
  store.set('other', {
    get isDirty() {
      return read();
    },
    labels: [],
  });
  read.mockClear();
  store.set('draft', { isDirty: false, labels: [] });
  store.set('draft', { isDirty: false, labels: ['Changed label'] });
  store.delete('draft');
  expect(read).not.toHaveBeenCalled();
  expect(store.getSummary().isDirty).toBe(false);
});
