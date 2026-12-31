import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { stubReducedMotion } from '../../../test/match-media.js';
import { VoiceOrb as RootVoiceOrb } from '../../index.js';
import { toOrbLevel, VoiceOrb } from './voice-orb.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('VoiceOrb', () => {
  it('UIC-VOICE-ORB-1.1 UIC-VOICE-ORB-2.1 is an image named by its label, with its options and decorative parts', () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<VoiceOrb label="Assistant's voice" id="orb" ref={ref} />);
    const orb = screen.getByRole('img', { name: "Assistant's voice" });
    expect(orb).toBe(ref.current);
    expect(orb).toHaveAttribute('id', 'orb');
    expect(orb).toHaveAttribute('data-state', 'idle');
    expect(orb).toHaveAttribute('data-pattern', 'swirl');
    expect(orb).toHaveAttribute('data-size', 'md');
    expect(container.querySelectorAll('.ui-voice-orb__ring')).toHaveLength(2);
    expect(container.querySelectorAll('.ui-voice-orb__body .ui-voice-orb__blob')).toHaveLength(3);
    expect(container.querySelector('.ui-voice-orb__glint')).toBeInTheDocument();
    expect(RootVoiceOrb).toBe(VoiceOrb);
    expectHooksMatchSpec(container, 'VOICE-ORB');
  });

  it('UIC-VOICE-ORB-1.1 publishes the state, pattern and size it is given', () => {
    const { container } = render(
      <VoiceOrb label="Your voice" state="speaking" pattern="ripple" size="lg" level={0.4} />,
    );
    const orb = screen.getByRole('img', { name: 'Your voice' });
    expect(orb).toHaveAttribute('data-state', 'speaking');
    expect(orb).toHaveAttribute('data-pattern', 'ripple');
    expect(orb).toHaveAttribute('data-size', 'lg');
    expectHooksMatchSpec(container, 'VOICE-ORB');
  });

  it('UIC-VOICE-ORB-1.2 publishes the level, clamped, and silence for a bad number', () => {
    const { rerender } = render(<VoiceOrb label="Voice" level={0.35} />);
    const orb = screen.getByRole('img', { name: 'Voice' });
    expect(orb.style.getPropertyValue('--ui-voice-orb-level')).toBe('0.35');
    rerender(<VoiceOrb label="Voice" level={4} />);
    expect(orb.style.getPropertyValue('--ui-voice-orb-level')).toBe('1');
    rerender(<VoiceOrb label="Voice" level={-1} />);
    expect(orb.style.getPropertyValue('--ui-voice-orb-level')).toBe('0');
    rerender(<VoiceOrb label="Voice" level={Number.NaN} />);
    expect(orb.style.getPropertyValue('--ui-voice-orb-level')).toBe('0');
    rerender(<VoiceOrb label="Voice" />);
    expect(orb.style.getPropertyValue('--ui-voice-orb-level')).toBe('0');
  });

  it('UIC-VOICE-ORB-1.2 holds a steady level under reduced motion', () => {
    expect(toOrbLevel(0.9, true)).toBe(0.5);
    expect(toOrbLevel(0.2, true)).toBe(0.5);
    expect(toOrbLevel(0.03, true)).toBe(0);
    stubReducedMotion();
    render(<VoiceOrb label="Voice" level={0.8} />);
    expect(
      screen.getByRole('img', { name: 'Voice' }).style.getPropertyValue('--ui-voice-orb-level'),
    ).toBe('0.5');
  });
});
