'use client';

// Web addresses in the rich composer: sent and pasted as chips that open them, and a button that
// opens those of the draft, since a press in the text box edits (specs/MESSAGE-COMPOSER.md,
// UIC-MESSAGE-COMPOSER-4.17 and 4.18).

import { useMemo } from 'react';
import { ExternalLinkGlyph } from '../../../core/glyphs.js';
import { useText } from '../../../core/provider.js';
import { composerStrings } from '../../../core/strings/index.js';
import { Button } from '../../button/button.js';
import { DropdownMenu } from '../../dropdown-menu/dropdown-menu.js';
import { webAddressHref } from '../../markdown/markdown-web-links.js';
import { composerHooks as hooks } from '../composer-hooks.js';
import type { MessageComposerMessage } from '../composer-message.js';
import { listMessageAddresses, resolveWebAddresses, withWebLinks } from '../composer-web-links.js';
import type { RichMessageComposerProps } from './rich-message-composer.js';

/**
 * With `webLinks`, the props that send each typed web address as a reference and show one as a
 * chip that opens it (UIC-MESSAGE-COMPOSER-4.17).
 */
export function useWebLinkProps<Props extends RichMessageComposerProps>(props: Props): Props {
  const { webLinks, onSubmit, onSubmitNow, getReference } = props;
  const linkedSubmit = useMemo(
    () =>
      webLinks && onSubmit
        ? (value: MessageComposerMessage) => onSubmit(withWebLinks(value))
        : onSubmit,
    [webLinks, onSubmit],
  );
  const linkedSubmitNow = useMemo(
    () =>
      webLinks && onSubmitNow
        ? (value: MessageComposerMessage) => onSubmitNow(withWebLinks(value))
        : onSubmitNow,
    [webLinks, onSubmitNow],
  );
  const linkedReference = useMemo(
    () => (webLinks ? resolveWebAddresses(getReference) : getReference),
    [webLinks, getReference],
  );
  if (!webLinks) return props;
  return {
    ...props,
    onSubmit: linkedSubmit,
    onSubmitNow: linkedSubmitNow,
    getReference: linkedReference,
  };
}

interface ComposerDraftLinksProps {
  message: MessageComposerMessage;
  /** Hears the address the reader opened. */
  onOpenLink: ((address: string) => void) | undefined;
}

/**
 * "Open link in draft" for the draft's one web address, or "Open a link in draft" listing them;
 * nothing without one.
 */
export function ComposerDraftLinks({ message, onOpenLink }: ComposerDraftLinksProps) {
  const strings = useText(composerStrings);
  const addresses = useMemo(() => listMessageAddresses(message), [message]);
  const [only, ...others] = addresses;
  if (only === undefined) return null;
  const className = hooks.slotClass('draft-links');
  if (others.length === 0) {
    return (
      <Button
        className={className}
        icon={ExternalLinkGlyph}
        label={strings.openDraftLink}
        tooltip={strings.openDraftLink}
        size="sm"
        href={webAddressHref(only)}
        isExternal
        onPress={() => onOpenLink?.(only)}
      />
    );
  }
  return (
    <DropdownMenu
      className={className}
      label={strings.openDraftLinks}
      iconOnly
      icon={ExternalLinkGlyph}
      size="sm"
      tooltip={strings.openDraftLinks}
      aria-label={strings.openDraftLinks}
      items={addresses.map((address) => ({
        id: address,
        label: address,
        href: webAddressHref(address),
        isExternal: true,
        onAction: () => onOpenLink?.(address),
      }))}
    />
  );
}
