import type { AriaLabellingProps } from '../core/events.js';

/** Parts the props that name and describe an element from the rest, for a root around that element. */
export function splitLabelling<T extends AriaLabellingProps>({
  'aria-label': label,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  'aria-details': details,
  ...rest
}: T) {
  const labelling: AriaLabellingProps = {
    'aria-label': label,
    'aria-labelledby': labelledBy,
    'aria-describedby': describedBy,
    'aria-details': details,
  };
  return { labelling, rest };
}
