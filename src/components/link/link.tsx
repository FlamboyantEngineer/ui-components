'use client';

import type { JSX, ReactElement, ReactNode, Ref } from 'react';
import type {
  AriaLabellingProps,
  FocusEventProps,
  HoverEventProps,
  PressEventProps,
} from '../../core/events.js';
import { ExternalLinkGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, InteractionState, NativeProps, RefProps } from '../../core/props.js';
import { Glyph, UiLink, useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Link as AriaLink } from '../../primitives/index.js';
import { isNewContextTarget, mergeSafeRel } from '../../utils/merge-safe-rel.js';
import type { ElementRender } from '../../utils/render-element.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';

/** Emphasis: `primary` takes the accent color, `secondary` the surrounding text color. */
export type LinkVariant = 'primary' | 'secondary';

/** When the stylesheet underlines the link. */
export type LinkUnderline = 'always' | 'hover' | 'none';

/** The states a link passes to `render` with its element's props. */
export interface LinkRenderState extends InteractionState {
  /** The link has `aria-current`. */
  isCurrent: boolean;
}

export interface LinkProps
  extends
    BaseProps,
    // React Aria's link reports no press-up: a press always starts on the link it ends on.
    Omit<PressEventProps, 'onPressUp'>,
    HoverEventProps,
    FocusEventProps,
    AriaLabellingProps,
    Pick<NativeProps<'a'>, 'target' | 'rel' | 'download' | 'title' | 'aria-current'>,
    // A disabled link, or one without `href`, renders a `<span>` and hands that to the ref.
    RefProps<HTMLAnchorElement | HTMLSpanElement> {
  /** The destination. Without it the link is a pressable `<span>`. */
  href?: string | undefined;
  /** Options handed to the provider's `navigate` with the `href`. */
  routerOptions?: unknown;
  /** Refuses interaction and drops the destination. */
  isDisabled?: boolean | undefined;
  /** The link text. */
  children?: ReactNode;
  /**
   * Replaces the provider's link renderer: receives the element's props, with an `href` when the
   * link navigates, and the link's state.
   */
  render?: ElementRender<'a', LinkRenderState> | undefined;
  /** Emphasis. Defaults to `primary`. */
  variant?: LinkVariant | undefined;
  /** The link stands on its own (a "View all" link, a list of links) rather than in running text. */
  isStandalone?: boolean | undefined;
  /** Underline policy. Defaults to `always` in running text and `hover` for a standalone link. */
  underline?: LinkUnderline | undefined;
  /** Opens the destination in a new tab: `target="_blank"` unless `target` is given. */
  isExternal?: boolean | undefined;
}

type LinkElementProps = JSX.IntrinsicElements['a'] | JSX.IntrinsicElements['span'];

const hooks = createHooks('link', ['external-icon', 'new-tab-label']);

/**
 * The hooks of a primary link in running text, for text that reads and acts as a link but opens a
 * menu instead of navigating, such as a message reference, so it takes the theme's link style.
 */
export function linkTextHookProps(state: { isHovered: boolean; isFocusVisible: boolean }) {
  return hooks.root({
    data: {
      variant: 'primary',
      standalone: false,
      underline: 'always',
      hovered: state.isHovered,
      focusVisible: state.isFocusVisible,
    },
  });
}

/**
 * The element's props with the caller's description kept first. A trigger around the link, such as
 * a hover card's, replaces `aria-describedby` with its own while it opens or offers a long press.
 */
function withOwnDescription<P extends LinkElementProps>(props: P, own: string | undefined): P {
  if (!own) return props;
  const ids = new Set([...own.split(/\s+/), ...(props['aria-describedby'] ?? '').split(/\s+/)]);
  ids.delete('');
  return { ...props, 'aria-describedby': [...ids].join(' ') };
}

/**
 * A link that navigates renders through the provider's link renderer; a disabled one, or one
 * without an `href` (such as the current crumb of a breadcrumb), is a span.
 */
export function renderLinkElement(
  props: JSX.IntrinsicElements['a'] | JSX.IntrinsicElements['span'],
): ReactElement {
  if ('href' in props && typeof props.href === 'string' && props['aria-disabled'] === undefined) {
    return <UiLink {...props} href={props.href} />;
  }
  const {
    href: _href,
    target: _target,
    rel: _rel,
    ...spanProps
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a link without href renders a span from the anchor props it was given
  } = props as JSX.IntrinsicElements['a'];
  return <span {...spanProps} />;
}

/**
 * The glyph and the visually hidden text of a link that opens in a new tab. The space before the
 * glyph also separates the content from the hidden text in the accessible name.
 */
function NewTabParts() {
  const strings = useText(commonStrings);
  return (
    <>
      {' '}
      <Glyph icon={ExternalLinkGlyph} className={hooks.slotClass('external-icon')} />
      <VisuallyHidden as="span" className={hooks.slotClass('new-tab-label')}>
        {strings.opensInNewTab}
      </VisuallyHidden>
    </>
  );
}

/**
 * A navigation link: it navigates through the provider's `navigate` and link
 * renderer, says when it opens a new tab, and without `href` is a pressable link.
 */
export function Link({
  variant = 'primary',
  isStandalone = false,
  underline = isStandalone ? 'hover' : 'always',
  isExternal = false,
  target = isExternal ? '_blank' : undefined,
  rel,
  title,
  routerOptions,
  children,
  render = renderLinkElement,
  className,
  ref,
  ...rest
}: LinkProps) {
  // A link without a destination, or a disabled one, is a span that opens nothing.
  const opensNewTab = isNewContextTarget(target) && rest.href !== undefined && !rest.isDisabled;
  return (
    <AriaLink
      {...rest}
      // The building block types its ref as the anchor, though it hands it the span it draws too.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the ref accepts each element the root may render, and this branch renders this one.
      ref={ref as Ref<HTMLAnchorElement> | undefined}
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- routerOptions passes through untouched to the host's router, whose option type the host declares to React Aria.
      routerOptions={routerOptions as never}
      {...hooks.root({
        className,
        props: rest,
        data: { variant, standalone: isStandalone, underline },
      })}
      target={target}
      rel={opensNewTab ? mergeSafeRel(target, rel) : rel}
      // The building block draws a `<span>` without `href`; its props fit an anchor's. It drops
      // `title`, so the title joins the props here.
      render={(props: LinkElementProps, state) =>
        render(
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the element props keep the link's own shape once the description joins them
          withOwnDescription(
            title === undefined ? props : { ...props, title },
            rest['aria-describedby'],
          ) as JSX.IntrinsicElements['a'],
          state,
        )
      }
    >
      {children}
      {opensNewTab ? <NewTabParts /> : null}
    </AriaLink>
  );
}
