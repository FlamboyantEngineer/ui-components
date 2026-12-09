import { describe, expect, it, vi } from 'vitest';
import { createFrameRealm } from '../../../test/frame-realm.js';
import { isFieldValueEqual, toFieldValueKey } from './field-value.js';

interface Loop {
  name: string;
  self?: Loop;
}

const adder = (offset: number) => (value: number) => value + offset;

describe('field values', () => {
  it('UIC-FIELD-2.3 compares texts and other primitives without building keys', () => {
    const stringify = vi.spyOn(JSON, 'stringify');
    const text = 'a'.repeat(100_000);
    expect(isFieldValueEqual(text, `${text}b`)).toBe(false);
    expect(isFieldValueEqual(text, '')).toBe(false);
    expect(isFieldValueEqual(text, text.slice(0))).toBe(true);
    expect(isFieldValueEqual(0, -0)).toBe(true);
    expect(isFieldValueEqual(Number.NaN, Number.NaN)).toBe(true);
    expect(isFieldValueEqual('1', 1)).toBe(false);
    expect(isFieldValueEqual(null, {})).toBe(false);
    expect(isFieldValueEqual([], undefined)).toBe(false);
    expect(stringify).not.toHaveBeenCalled();
    stringify.mockRestore();
  });

  it('UIC-FIELD-2.3 compares values by structure, ignoring key order and identity', () => {
    expect(isFieldValueEqual({ b: [1, { c: 2 }], a: 'x' }, { a: 'x', b: [1, { c: 2 }] })).toBe(
      true,
    );
    expect(isFieldValueEqual({ a: 'x' }, { a: 'y' })).toBe(false);
    expect(isFieldValueEqual([1, 2], [2, 1])).toBe(false);
    expect(isFieldValueEqual(new Date(0), new Date(0))).toBe(true);
    expect(isFieldValueEqual(null, undefined)).toBe(false);
  });

  it('UIC-FIELD-2.3 compares functions by identity and ends on values that hold themselves', () => {
    expect(isFieldValueEqual(adder(1), adder(2))).toBe(false);
    const add = adder(1);
    expect(isFieldValueEqual({ add }, { add })).toBe(true);
    const loop: Loop = { name: 'a' };
    loop.self = loop;
    const list: unknown[] = [1];
    list.push(list);
    expect(isFieldValueEqual(loop, loop)).toBe(true);
    expect(toFieldValueKey(loop)).toBe(toFieldValueKey(loop));
    expect(isFieldValueEqual({ loop }, { loop: { name: 'a' } })).toBe(false);
    expect(isFieldValueEqual([list], [list])).toBe(true);
    expect(() => toFieldValueKey({ inner: { loop, list } })).not.toThrow();
  });

  it('UIC-FIELD-2.3 keys invalid dates and big integers, and compares other objects by identity', () => {
    expect(isFieldValueEqual(new Date(Number.NaN), new Date(Number.NaN))).toBe(true);
    expect(isFieldValueEqual(new Date(Number.NaN), new Date(0))).toBe(false);
    expect(isFieldValueEqual(10n, 10n)).toBe(true);
    expect(isFieldValueEqual(10n, 11n)).toBe(false);
    expect(isFieldValueEqual(10n, 10)).toBe(false);
    const map = new Map([['a', 1]]);
    expect(isFieldValueEqual(map, map)).toBe(true);
    expect(isFieldValueEqual(map, new Map([['b', 2]]))).toBe(false);
    expect(isFieldValueEqual(new Set([1]), new Set([2]))).toBe(false);
    const file = new File(['a'], 'a.txt');
    expect(isFieldValueEqual([file], [file])).toBe(true);
    expect(isFieldValueEqual([file], [new File(['b'], 'b.txt')])).toBe(false);
  });

  it('UIC-FIELD-2.3 keeps non-finite numbers distinct from one another and null', () => {
    const choices = [null, Number.NaN, Infinity, -Infinity];
    for (const left of choices) {
      for (const right of choices) {
        expect(isFieldValueEqual({ amount: left }, { amount: right })).toBe(Object.is(left, right));
      }
    }
  });

  it('UIC-FIELD-2.3 compares class instances by identity and plain records across windows by content', () => {
    class Measurement {
      value = 1;
    }
    const value = new Measurement();
    expect(isFieldValueEqual([value], [value])).toBe(true);
    expect(isFieldValueEqual([value], [new Measurement()])).toBe(false);
    class NullMeasurement extends null {}
    const measurement = Object.create(NullMeasurement.prototype);
    expect(isFieldValueEqual(measurement, Object.create(NullMeasurement.prototype))).toBe(false);
    const frame = createFrameRealm();
    const records = [Object.create(null), new frame.Object(), frame.Object.create(null)];
    for (const record of records) {
      expect(isFieldValueEqual(Object.assign(record, { value: 1 }), { value: 1 })).toBe(true);
    }
  });

  it('UIC-FIELD-2.3 walks an object value once however often it is compared', () => {
    const entries = vi.spyOn(Object, 'entries');
    const nested = { text: 'one' };
    const value = { type: 'doc', content: [nested] };
    const key = toFieldValueKey(value);
    expect(isFieldValueEqual(value, { content: [{ text: 'one' }], type: 'doc' })).toBe(true);
    expect(isFieldValueEqual(value, { type: 'doc', content: [] })).toBe(false);
    expect(toFieldValueKey(value)).toBe(key);
    const walks = (target: WeakKey) => entries.mock.calls.filter(([arg]) => arg === target).length;
    expect(walks(value)).toBe(1);
    expect(walks(nested)).toBe(1);
  });
});

describe('field values from another window', () => {
  it('UIC-FIELD-2.3 compares dates of a frame like local ones', () => {
    const realm = createFrameRealm();
    const first = new realm.Date(2026, 10, 4, 12);
    const second = new realm.Date(2026, 10, 5, 12);
    expect(isFieldValueEqual(first, second)).toBe(false);
    expect(isFieldValueEqual(first, new Date(2026, 10, 4, 12))).toBe(true);
    expect(toFieldValueKey(first)).toBe(toFieldValueKey(new Date(2026, 10, 4, 12)));
    expect(isFieldValueEqual({ due: first }, { due: second })).toBe(false);
  });
});
