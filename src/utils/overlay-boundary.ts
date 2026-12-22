// The boundary an overlay stays inside, in the coordinates React Aria reads one in.

/**
 * A stand-in for `boundary` that React Aria measures rightly on a scrolled page. React Aria 3.53
 * adds the page's scroll to a custom boundary's place on screen and then compares it with places on
 * screen, so the room beside the anchor came out too small by exactly the scroll, down to nothing.
 * The stand-in reports the place less the scroll. Drop it when a pinned React Aria compares alike.
 */
export function toScrolledBoundary(boundary: Element): Element {
  const { ownerDocument } = boundary;
  const standIn = ownerDocument.createElement('div');
  standIn.getBoundingClientRect = () => {
    const { left, top, width, height } = boundary.getBoundingClientRect();
    const { scrollLeft, scrollTop } = ownerDocument.documentElement;
    return new DOMRect(left - scrollLeft, top - scrollTop, width, height);
  };
  return standIn;
}
