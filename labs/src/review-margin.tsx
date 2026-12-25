import { useSyncExternalStore } from 'react';
import {
  AnnotationMargin,
  type AnnotationMarginProps,
} from '../../src/components/annotation-layer/annotation-layer.js';

/** A page too narrow for the text and a column of cards beside it. */
const narrowPage = window.matchMedia('(width < 36rem)');

function subscribe(onChange: () => void) {
  narrowPage.addEventListener('change', onChange);
  return () => narrowPage.removeEventListener('change', onChange);
}

/** A margin of cards that turns into markers on a narrow page, as a host does on a phone. */
export function ReviewMargin(props: Omit<AnnotationMarginProps, 'presentation'>) {
  const isNarrow = useSyncExternalStore(subscribe, () => narrowPage.matches);
  return <AnnotationMargin {...props} presentation={isNarrow ? 'icons' : 'cards'} />;
}
