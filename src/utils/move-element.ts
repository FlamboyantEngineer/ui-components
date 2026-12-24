// Moving an element a component keeps mounted from one holder in the page to another.

/** The scroll positions within `element`, as a function that puts them back after a move. */
export function readScrollPositions(element: HTMLElement): () => void {
  const scrolled = [...element.querySelectorAll('*')].flatMap((node) => {
    const { scrollTop, scrollLeft } = node;
    return scrollTop === 0 && scrollLeft === 0 ? [] : [{ node, scrollTop, scrollLeft }];
  });
  return () => {
    for (const { node, scrollTop, scrollLeft } of scrolled) {
      node.scrollTop = scrollTop;
      node.scrollLeft = scrollLeft;
    }
  };
}

/** Moves `element` to the end of `holder`: with `moveBefore`, which keeps frames and media going. */
export function moveInto(holder: Element, element: HTMLElement): void {
  const isInPlace =
    element.isConnected &&
    holder.isConnected &&
    holder.ownerDocument === element.ownerDocument &&
    typeof holder.moveBefore === 'function';
  if (isInPlace) holder.moveBefore(element, null);
  else holder.append(element);
}
