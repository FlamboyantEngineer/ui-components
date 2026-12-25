import { describe, expect, it } from 'vitest';
import { resolveSubmenuShift } from './submenu-shift.js';

describe('resolveSubmenuShift', () => {
  it.each([
    ['fits', { left: 130, right: 312 }, 0],
    ['is cut at the left', { left: -54, right: 128 }, 62],
    ['is cut at the right', { left: 199, right: 381 }, -69],
    ['is wider than the viewport', { left: -40, right: 360 }, 48],
    ['is wide and reaches past the right', { left: 40, right: 380 }, -32],
  ])('UIC-MENU-4.5 keeps a submenu that %s 8 pixels inside a 320 pixel view', (_, box, shift) => {
    expect(resolveSubmenuShift({ ...box, viewportWidth: 320 })).toBe(shift);
  });
});
