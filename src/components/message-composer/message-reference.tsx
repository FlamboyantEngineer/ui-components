'use client';

import type { ReactNode } from 'react';
import { CloseGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Button } from '../button/button.js';
import { HoverCard, HoverCardTrigger, PreviewTrigger } from '../hover-card/hover-card.js';
import type { IconSource } from '../icon/icon.js';
import { Label } from '../label/label.js';
import { Link } from '../link/link.js';

/** An opaque reference carried by a message token. */
export interface MessageReferenceData {
  id: string;
  label: string;
  /** Host-defined scope; the library does not interpret it. */
  recordType?: string | undefined;
}

/** An icon link after a reference's label, such as one that opens the record in one editor. */
export interface MessageReferenceLink {
  /** Names the link and is its tooltip, for example "Open in diagram editor". */
  label: string;
  /** The host's glyph for the destination. */
  icon: Exclude<IconSource, null | undefined | false>;
  href: string;
  isExternal?: boolean | undefined;
}

/** Host-owned content and navigation for an inline reference. */
export interface MessageReferencePresentation {
  /** Replaces the token label, for example when its target is unavailable. */
  label?: string | undefined;
  name?: string | undefined;
  icon?: IconSource;
  href?: string | undefined;
  isExternal?: boolean | undefined;
  /** `false` keeps the label from linking to `href`, so only the icon `links` navigate. */
  isLabelLink?: boolean | undefined;
  /** Icon links after the label, in order: other places to open the record, such as editors. */
  links?: readonly MessageReferenceLink[] | undefined;
  /** Optional neutral supporting content. */
  description?: ReactNode;
  /**
   * Content shown on hover and keyboard focus: from the link, or, without `href`, from the label,
   * which becomes a button.
   */
  preview?: ReactNode;
}

export type MessageReferenceResolver = (
  reference: MessageReferenceData,
) => MessageReferencePresentation | undefined;

export interface MessageReferenceProps
  extends BaseProps, RefProps<HTMLSpanElement>, MessageReferencePresentation {
  label: string;
  onRemove?: (() => void) | undefined;
}

const hooks = createHooks('message-reference', [
  'content',
  'links',
  'link',
  'description',
  'remove',
  'preview',
]);

/** The icon links after the label, each named by its label and showing it as a tooltip. */
function ReferenceLinks({ links }: { links: readonly MessageReferenceLink[] }) {
  return (
    <span {...hooks.slot('links')}>
      {links.map((link) => (
        <Button
          key={`${link.href} ${link.label}`}
          className={hooks.slotClass('link')}
          icon={link.icon}
          size="xs"
          label={link.label}
          tooltip={link.label}
          href={link.href}
          isExternal={link.isExternal}
        />
      ))}
    </span>
  );
}

/** A message reference with host content, optional navigation, preview and removal. */
export function MessageReference({
  label,
  name,
  icon,
  href: givenHref,
  isExternal,
  isLabelLink = true,
  links,
  description,
  preview,
  onRemove,
  className,
  id,
  ref,
  ...rest
}: MessageReferenceProps) {
  const strings = useText(commonStrings);
  const href = isLabelLink ? givenHref : undefined;
  const text = name ? `${label} ${name}` : label;
  const content = <Label icon={icon} label={text} />;
  const hasPreview = preview !== undefined && preview !== null && preview !== false;
  // A link opens the preview on hover and focus; without one the label is a button that does.
  const target = href ? (
    <HoverCardTrigger isDisabled={!hasPreview}>
      <span {...hooks.slot('content')}>
        <Link href={href} isExternal={isExternal}>
          {content}
        </Link>
      </span>
      {hasPreview ? (
        <HoverCard className={hooks.slotClass('preview')} aria-label={text}>
          {preview}
        </HoverCard>
      ) : null}
    </HoverCardTrigger>
  ) : (
    <span {...hooks.slot('content')}>
      {hasPreview ? (
        <PreviewTrigger trigger="hover" preview={preview}>
          {content}
        </PreviewTrigger>
      ) : (
        content
      )}
    </span>
  );
  return (
    <span {...hooks.root({ className, props: rest })} id={id} ref={ref}>
      {target}
      {links && links.length > 0 ? <ReferenceLinks links={links} /> : null}
      {description ? (
        <>
          {' '}
          <span {...hooks.slot('description')}>{description}</span>
        </>
      ) : null}
      {onRemove ? (
        <Button
          className={hooks.slotClass('remove')}
          icon={CloseGlyph}
          size="xs"
          label={strings.removeItem(label)}
          onPress={onRemove}
        />
      ) : null}
    </span>
  );
}
