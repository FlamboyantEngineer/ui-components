// A named readout of a lab's last value or event, which the browser tests read by its name.

import type { ReactNode } from 'react';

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
