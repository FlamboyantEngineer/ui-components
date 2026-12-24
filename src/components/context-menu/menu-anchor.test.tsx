import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMenuAnchor } from './menu-anchor.js';

describe('useMenuAnchor', () => {
  it('UIC-OVERLAY-POSITION-1.5 places a menu at a point against a box without a size', () => {
    const { result } = renderHook(() =>
      useMenuAnchor({ anchor: { x: 30, y: 45 }, owner: { current: document.body } }),
    );
    const box = result.current.getTargetRect?.();
    expect(box).toMatchObject({ left: 30, top: 45, right: 30, bottom: 45, width: 0, height: 0 });
  });
});
