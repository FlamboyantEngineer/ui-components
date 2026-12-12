import { describe, expect, it } from 'vitest';
import { chooseMenuFlow, submenuPlacement } from './menu-flow.js';

const viewportWidth = 1000;
const menu = (left: number, width = 180) => ({ left, right: left + width, width });

describe('menu flow', () => {
  it('UIC-MENU-4.5 keeps submenus at the end while a menu as wide fits there', () => {
    expect(
      chooseMenuFlow({ rect: menu(100), viewportWidth, preferred: 'end', isRightToLeft: false }),
    ).toBe('end');
    expect(submenuPlacement('end')).toBe('end top');
  });

  it('UIC-MENU-4.5 sends submenus toward the start at the end of the line', () => {
    expect(
      chooseMenuFlow({ rect: menu(800), viewportWidth, preferred: 'end', isRightToLeft: false }),
    ).toBe('start');
    expect(
      chooseMenuFlow({ rect: menu(20), viewportWidth, preferred: 'end', isRightToLeft: true }),
    ).toBe('start');
    expect(submenuPlacement('start')).toBe('start top');
  });

  it('UIC-MENU-4.5 keeps a level that opened toward the start going that way while it fits', () => {
    expect(
      chooseMenuFlow({ rect: menu(400), viewportWidth, preferred: 'start', isRightToLeft: false }),
    ).toBe('start');
    expect(
      chooseMenuFlow({ rect: menu(100), viewportWidth, preferred: 'start', isRightToLeft: false }),
    ).toBe('end');
  });

  it('UIC-MENU-4.5 picks the side with more room when neither fits', () => {
    expect(
      chooseMenuFlow({
        rect: menu(300, 500),
        viewportWidth: 1000,
        preferred: 'end',
        isRightToLeft: false,
      }),
    ).toBe('start');
  });
});
