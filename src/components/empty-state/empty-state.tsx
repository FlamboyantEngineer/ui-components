'use client';

import type { ReactNode } from 'react';
import { useHeadingLevel } from '../../core/heading-level.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, NativeProps, RefProps, Size } from '../../core/props.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { Icon, type IconSource, toIconProps } from '../icon/icon.js';
import { Spinner } from '../progress-bar/progress-bar.js';
import type { HeadingLevel } from '../section-header/section-header.js';

/** `empty`: loaded with nothing to show. `loading`: being fetched. `error`: could not load. */
export type EmptyStateVariant = 'empty' | 'loading' | 'error';

export type EmptyStateSize = Extract<Size, 'sm' | 'md'>;

export interface EmptyStateProps
  extends BaseProps, RefProps<HTMLElement>, Pick<NativeProps<'section'>, 'hidden'> {
  /**
   * The notice's role. While loading it is a `status` region; `presentation` keeps it silent where a
   * region of the page's own says so already.
   */
  role?: 'status' | 'presentation' | undefined;
  /** One line on what is missing, what is loading or what the reader can do next. */
  description: ReactNode;
  /** An optional heading over the description. */
  title?: ReactNode;
  /** What the notice stands for. Defaults to `empty`. */
  variant?: EmptyStateVariant | undefined;
  /** `sm` for dense containers, `md` (the default) elsewhere. */
  size?: EmptyStateSize | undefined;
  /** The title's heading level. Defaults to 3. */
  headingLevel?: HeadingLevel | undefined;
  /** A decorative illustration or glyph over the text: a imported icon component or rendered element. */
  icon?: IconSource;
  /** Calls to action under the description, such as a button that adds the first item. */
  actions?: ReactNode;
}

export interface EmptyTitleProps extends BaseProps, RefProps<HTMLHeadingElement> {
  /** Defaults to one below the enclosing section's heading, else 3. */
  headingLevel?: HeadingLevel | undefined;
  children?: ReactNode;
}

export interface EmptyDescriptionProps extends BaseProps, RefProps<HTMLParagraphElement> {
  children?: ReactNode;
}

const hooks = createHooks('empty-state', ['spinner', 'icon', 'title', 'description', 'actions'], {
  root: 'empty',
  icon: 'empty-icon',
  title: 'empty-title',
  description: 'empty-description',
  actions: 'empty-content',
});

const loadingRegion = { role: 'status', 'aria-live': 'polite', 'aria-atomic': true } as const;

/** The decorative lead: the spinner while loading, else the icon, if any. */
function EmptyStateLead({ icon, isLoading }: { icon: IconSource; isLoading: boolean }) {
  if (isLoading) return <Spinner size="sm" className={hooks.slotClass('spinner')} />;
  if (!icon) return null;
  return <Icon {...toIconProps(icon)} {...hooks.slot('icon')} />;
}

/** The notice's heading. */
export function EmptyTitle({ className, headingLevel, ...rest }: EmptyTitleProps) {
  const Heading = `h${useHeadingLevel(headingLevel)}` as const;
  return <Heading {...rest} {...hooks.slot('title', undefined, className)} />;
}

/** Explains what is missing or what the reader can do next. */
export function EmptyDescription({ className, ...rest }: EmptyDescriptionProps) {
  return <p {...rest} {...hooks.slot('description', undefined, className)} />;
}

/**
 * The notice a collection, panel or section shows in place of its content while it loads, when it
 * has nothing to show, or when it could not load.
 */
export function EmptyState({
  description,
  title,
  variant = 'empty',
  size = 'md',
  headingLevel,
  icon,
  actions,
  className,
  role,
  ...rest
}: EmptyStateProps) {
  const isLoading = variant === 'loading';

  return (
    <section
      {...rest}
      {...hooks.root({ className, data: { variant, size } })}
      {...(isLoading && role !== 'presentation' ? loadingRegion : { role })}
    >
      <EmptyStateLead icon={icon} isLoading={isLoading} />
      {isEmptyNode(title) ? null : <EmptyTitle headingLevel={headingLevel}>{title}</EmptyTitle>}
      <EmptyDescription>{description}</EmptyDescription>
      {isEmptyNode(actions) ? null : <div {...hooks.slot('actions')}>{actions}</div>}
    </section>
  );
}
