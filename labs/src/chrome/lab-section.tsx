import { type ReactNode, useId } from 'react';

export interface LabSectionProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}

/** The titles a `?section=` query names; a page that names none draws every section. */
const namedSections = new URLSearchParams(location.search).getAll('section');

/** One titled block of a lab page. */
export function LabSection({ title, description, children }: LabSectionProps) {
  const id = useId();
  if (namedSections.length > 0 && !namedSections.includes(title)) return null;
  return (
    <section aria-labelledby={id} data-lab-section={title}>
      <h2 id={id}>{title}</h2>
      {description ? <p>{description}</p> : null}
      {children}
    </section>
  );
}
