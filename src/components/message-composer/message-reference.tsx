'use client';

import type { ReactNode } from 'react';
import { ChevronDownGlyph, CloseGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Button } from '../button/button.js';
import { ContextMenuTrigger } from '../context-menu/context-menu.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { HoverCard, HoverCardTrigger, PreviewTrigger } from '../hover-card/hover-card.js';
import type { IconSource } from '../icon/icon.js';
import { Label } from '../label/label.js';
import { Link } from '../link/link.js';
import { Menu, type MenuItemEntry } from '../menu/menu.js';
import { TextMatch } from '../text-match/text-match.js';
import { ReferenceTextLink } from './message-reference-link.js';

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
  /**
   * Puts `links` in a menu instead of icon buttons. This text names the menu, such as "Open in…"
   * or "View in…"; it opens from a small button after the label and as the reference's context
   * menu, each item showing a link's glyph and label.
   */
  linksMenuLabel?: string | undefined;
  /**
   * `chip` (the default) draws a box around the reference; `inline` draws none and keeps its icon
   * links at the text's size, so it takes a word's room in running text; `link` draws its text as
   * an ordinary link, with no icons or buttons, whose click or secondary click opens the menu of
   * its `links`.
   */
  variant?: MessageReferenceVariant | undefined;
  /** Optional neutral supporting content. */
  description?: ReactNode;
  /**
   * Content shown on hover and keyboard focus: from the link, or, without `href`, from the label,
   * which becomes a button.
   */
  preview?: ReactNode;
}

/** How a reference draws in text: boxed as a chip, inline as words, or as a link in the text. */
export type MessageReferenceVariant = 'chip' | 'inline' | 'link';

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
  'links-menu',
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

function toMenuEntries(links: readonly MessageReferenceLink[]): MenuItemEntry[] {
  return links.map((link, index) => ({
    id: `${index}`,
    label: link.label,
    icon: link.icon,
    href: link.href,
    isExternal: link.isExternal,
  }));
}

/** The links in a menu opened by a small button after the label, named by `label`. */
function ReferenceLinksMenu({
  links,
  label,
}: {
  links: readonly MessageReferenceLink[];
  label: string;
}) {
  return (
    <span {...hooks.slot('links')}>
      <DropdownMenu
        className={hooks.slotClass('links-menu')}
        label={label}
        iconOnly
        icon={ChevronDownGlyph}
        size="xs"
        tooltip={label}
        aria-label={label}
        items={toMenuEntries(links)}
      />
    </span>
  );
}

interface ReferenceTargetProps {
  href: string | undefined;
  isExternal: boolean | undefined;
  text: string;
  content: ReactNode;
  preview: ReactNode;
}

/** The label: a link that opens the preview on hover and focus, or, without one, a button that does. */
function ReferenceTarget({ href, isExternal, text, content, preview }: ReferenceTargetProps) {
  const hasPreview = preview !== undefined && preview !== null && preview !== false;
  return href ? (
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
}

/** The icon links, or the menu holding them when the host names one. */
function ReferenceLinkGroup({
  links,
  menuLabel,
}: {
  links: readonly MessageReferenceLink[] | undefined;
  menuLabel: string | undefined;
}) {
  if (!links || links.length === 0) return null;
  if (menuLabel === undefined) return <ReferenceLinks links={links} />;
  return <ReferenceLinksMenu links={links} label={menuLabel} />;
}

/** The supporting description after a literal space, so copied and accessible text reads well. */
function ReferenceDescription({ description }: { description: ReactNode }) {
  if (!description) return null;
  return (
    <>
      {' '}
      <span {...hooks.slot('description')}>{description}</span>
    </>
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
  linksMenuLabel,
  variant = 'chip',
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
  const root = hooks.root({ className, props: rest, data: { variant } });
  if (variant === 'link') {
    return (
      <span {...root} id={id} ref={ref}>
        <ReferenceTextLink
          text={text}
          href={href}
          isExternal={isExternal}
          entries={toMenuEntries(links ?? [])}
          menuLabel={linksMenuLabel}
          slotProps={hooks.slot('content')}
        />
        <ReferenceDescription description={description} />
      </span>
    );
  }
  const target = (
    <ReferenceTarget
      href={href}
      isExternal={isExternal}
      text={text}
      content={<Label icon={icon} label={<TextMatch>{text}</TextMatch>} />}
      preview={preview}
    />
  );
  const menuLinks = linksMenuLabel === undefined ? [] : (links ?? []);
  const reference = (
    <span {...root} id={id} ref={ref}>
      {target}
      <ReferenceLinkGroup links={links} menuLabel={linksMenuLabel} />
      <ReferenceDescription description={description} />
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
  if (menuLinks.length === 0) return reference;
  return (
    <ContextMenuTrigger aria-label={linksMenuLabel}>
      {reference}
      <Menu aria-label={linksMenuLabel} items={toMenuEntries(menuLinks)} />
    </ContextMenuTrigger>
  );
}
