// A named readout of a lab's last value, last event or log of events, which the browser tests read
// by its name.

import { type ReactNode, useCallback, useState } from 'react';

/** A readout whose visible words differ from the name the tests read it by. */
export function LabReadout({
  name,
  label,
  value,
}: {
  name: string;
  label: string;
  value: ReactNode;
}) {
  return (
    <p>
      {label}: <output data-lab-output={name}>{value}</output>
    </p>
  );
}

export function LabOutput({ name, children }: { name: string; children: ReactNode }) {
  return <LabReadout name={name} label={name} value={children} />;
}

/**
 * A log of what a lab's callbacks reported and the readout that shows it: `add` appends entries,
 * `clear` empties it, `entries` holds them and `output` draws them joined, or `empty` without any.
 */
export function useLabLog(
  name: string,
  {
    label = name,
    limit = Infinity,
    separator = ', ',
    empty = 'none',
  }: {
    label?: string;
    /** How many of the newest entries it keeps; every one by default. */
    limit?: number;
    separator?: string;
    empty?: string;
  } = {},
) {
  const [entries, setEntries] = useState<string[]>([]);
  const add = useCallback(
    (...added: string[]) => setEntries((list) => [...list, ...added].slice(-limit)),
    [limit],
  );
  const clear = useCallback(() => setEntries([]), []);
  const output = <LabReadout name={name} label={label} value={entries.join(separator) || empty} />;
  return { entries, add, clear, output };
}
