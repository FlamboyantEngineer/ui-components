import type { CSSProperties, ReactNode } from 'react';

/** The region has no box of its own, so an empty one takes no room and adds no gap. */
const style: CSSProperties = { display: 'contents' };

/**
 * The polite live region around a notice that comes and goes, such as "No results". Render it
 * always and only its content while there is something to say: several screen readers skip a live
 * region that enters the page together with its text.
 */
export function StatusRegion({ children }: { children?: ReactNode }) {
  return (
    <div role="status" style={style}>
      {children}
    </div>
  );
}
