import { expect, it } from 'vitest';
import { findSpan, getReadingFormat, getValueFormat } from './value-format.js';

it('UIC-CHART-4.7 writes a small value with three figures and an ordinary one as before', () => {
  const { format } = getValueFormat('en-US', undefined, 100);
  expect([0.0002, 0.00012345, -0.0001, 0, -0, 1234.5678, 12.5].map(format)).toEqual([
    '0.0002',
    '0.000123',
    '-0.0001',
    '0',
    '0',
    '1,234.568',
    '12.5',
  ]);
});

it('UIC-CHART-4.7 writes the digits close values need to differ', () => {
  const values = [1.0001, 1.0002, 1.0004];
  const { format } = getValueFormat('en-US', undefined, findSpan(values));
  expect(values.map(format)).toEqual(['1.0001', '1.0002', '1.0004']);
  expect(format(0.1 + 0.2)).toBe('0.3');
});

it('UIC-CHART-4.7 keeps the digits a host asks for, without a negative zero', () => {
  const money = getValueFormat('en-US', { style: 'currency', currency: 'USD' }, 0);
  expect(money.format(0.0002)).toBe('$0.00');
  expect(getValueFormat('en-US', { maximumFractionDigits: 1 }, 0).format(-0.01)).toBe('0');
  const percent = getValueFormat('en-US', { style: 'percent' }, 1);
  expect([0.123, 0.002].map(percent.format)).toEqual(['12%', '0.2%']);
});

it('UIC-CHART-15.2 writes readings without rounding noise, in the locale', () => {
  expect([0.4 - 0.1, 1234.5, -0, 2.5e-7].map(getReadingFormat('en-US'))).toEqual([
    '0.3',
    '1,234.5',
    '0',
    '2.5E-7',
  ]);
  expect(getReadingFormat('de-DE')(0.7 - 0.1)).toBe('0,6');
});

it('UIC-CHART-4.7 writes a value of any smallness with its three figures, never 0', () => {
  const values = [1e-25, 5e-25];
  const { format } = getValueFormat('en-US', undefined, findSpan(values));
  expect(values.map(format)).toEqual([
    '0.0000000000000000000000001',
    '0.0000000000000000000000005',
  ]);
  expect(getValueFormat('en-US', undefined, 0).format(1.23456e-150)).toBe('1.23E-150');
});
