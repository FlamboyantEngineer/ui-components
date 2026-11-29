import { expect, it } from 'vitest';
import { createFrameRealm } from '../../../test/frame-realm.js';
import { isMiniAppState } from './mini-app-state.js';

it('UIC-MINI-APP-2.3 accepts JSON records from either realm and rejects nested class instances', () => {
  class NullRecord extends null {}
  const frame = createFrameRealm();
  const records = [{}, Object.create(null), new frame.Object(), frame.Object.create(null)];
  for (const record of records) {
    expect(isMiniAppState({ saved: Object.assign(record, { count: 1 }) })).toBe(true);
  }
  expect(isMiniAppState({ saved: Object.create(NullRecord.prototype) })).toBe(false);
});
