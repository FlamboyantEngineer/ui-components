import { describe, expect, it } from 'vitest';
import { ownFormReset } from './own-form-reset.js';

/** A form with its reset owned, and a control that wraps the reset as React Aria's do. */
function setUp() {
  const form = document.createElement('form');
  document.body.append(form);
  ownFormReset(form);
  const log: string[] = [];
  form.addEventListener('reset', () => log.push('reset'));
  const wrap = (name: string) => {
    const found = form.reset;
    form.reset = () => {
      log.push(`${name} in`);
      found.call(form);
      log.push(`${name} out`);
    };
    return () => {
      form.reset = found;
    };
  };
  const run = () => {
    log.length = 0;
    form.reset();
    return log.join(', ');
  };
  return { form, wrap, run };
}

describe('ownFormReset', () => {
  it('UIC-FORM-1.9 runs the native reset once, inside every wrapper still there', () => {
    const { form, wrap, run } = setUp();
    expect(run()).toBe('reset');
    const leaveA = wrap('a');
    const leaveB = wrap('b');
    const leaveC = wrap('c');
    expect(run()).toBe('c in, b in, a in, reset, a out, b out, c out');
    // React removes a section's controls from the first to the last.
    leaveA();
    expect(run()).toBe('c in, b in, reset, b out, c out');
    leaveB();
    const leaveD = wrap('d');
    leaveC();
    expect(run()).toBe('d in, reset, d out');
    leaveD();
    expect(run()).toBe('reset');
    ownFormReset(form);
    expect(run()).toBe('reset');
  });

  it('UIC-FORM-1.9 leaves a form whose control is named reset, and no form, alone', () => {
    const form = document.createElement('form');
    form.innerHTML = '<input name="reset" value="pear">';
    ownFormReset(form);
    expect(Object.getOwnPropertyDescriptor(form, 'reset')?.set).toBeUndefined();
    expect(() => ownFormReset(null)).not.toThrow();
  });
});
