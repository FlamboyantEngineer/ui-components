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

it('UIC-MINI-APP-2.3 refuses a value that holds one object twice without following every path', () => {
  let shared: unknown = 1;
  for (let level = 0; level < 60; level += 1) shared = [shared, shared];
  expect(isMiniAppState(shared)).toBe(false);
  const cycle: { self?: unknown } = {};
  cycle.self = cycle;
  expect(isMiniAppState(cycle)).toBe(false);
  expect(isMiniAppState([['a'], ['a']])).toBe(true);
});

it('UIC-MINI-APP-2.3 refuses an array with holes at once', () => {
  expect(isMiniAppState(Array.from({ length: 3 }, () => null))).toBe(true);
  expect(isMiniAppState({ rows: new Array(4_294_967_295) })).toBe(false);
});
