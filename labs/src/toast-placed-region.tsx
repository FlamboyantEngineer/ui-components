import { useState } from 'react';
import { PortalContainerProvider } from '../../src/components/portal/portal.js';
import { ToastRegion, type ToastRegionProps } from '../../src/components/toast/toast.js';

/** A toast region drawn in a box of the lab page instead of in the window's corner. */
export function PlacedToastRegion({
  height = 96,
  ...props
}: ToastRegionProps & { height?: number }) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  return (
    // The transform makes the box, not the window, hold the region's fixed position.
    <div ref={setBox} style={{ width: 432, maxWidth: '100%', height, transform: 'translate(0)' }}>
      <PortalContainerProvider container={box}>
        <ToastRegion {...props} />
      </PortalContainerProvider>
    </div>
  );
}
