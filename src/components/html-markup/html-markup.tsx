'use client';

import { createContext, createElement, Fragment, type ReactNode, use, useMemo } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { UiLink } from '../../core/provider.js';
import { mapTreeToDepth } from '../../utils/map-tree.js';
import { type MarkupImagePolicy, maxMarkupDepth } from '../../utils/markup.js';
import { untrustedImageProps } from '../../utils/safe-url.js';
import { walkTree } from '../../utils/walk-tree.js';
import { Checkbox } from '../checkbox/checkbox.js';
import { TextMatch } from '../text-match/text-match.js';
import {
  defaultHtmlPolicy,
  type HtmlElementNode,
  type HtmlNode,
  type HtmlPolicy,
  sanitizeHtml,
} from './sanitize-html.js';

export interface HtmlMarkupProps extends RefProps<HTMLDivElement>, BaseProps {
  /** The HTML fragment to show, for example stored rich text. It is sanitized before rendering. */
  markup: string;
  /** What the sanitizer keeps. Defaults to `defaultHtmlPolicy`. */
  policy?: HtmlPolicy | undefined;
  /**
   * How images show. `show` (the default) loads each from its source, without a referrer and
   * lazily; `link` loads nothing and shows a link to the source named by its `alt` (the address
   * where it has none), plain text inside another link. Use `link` for content from an untrusted
   * writer whose images could track who reads it.
   */
  images?: MarkupImagePolicy | undefined;
  /**
   * Replaces a kept element: receives the sanitized element and its rendered children. Return
   * `undefined` to keep the default element, `null` to render nothing.
   */
  renderElement?: ((element: HtmlElementNode, children: ReactNode) => ReactNode) | undefined;
}

const hooks = createHooks('html-markup', ['image-link', 'task']);

const reactPropNames = new Map<string, string>([
  ['accesskey', 'accessKey'],
  ['class', 'className'],
  ['colspan', 'colSpan'],
  ['crossorigin', 'crossOrigin'],
  ['datetime', 'dateTime'],
  ['hreflang', 'hrefLang'],
  ['referrerpolicy', 'referrerPolicy'],
  ['rowspan', 'rowSpan'],
  ['srcset', 'srcSet'],
  ['tabindex', 'tabIndex'],
  ['usemap', 'useMap'],
]);

const booleanAttributes = new Set(['checked', 'disabled', 'hidden', 'open', 'reversed']);

/** React props for an element written in markup: attribute text, or `true` for a boolean attribute. */
interface MarkupElementProps {
  [prop: string]: string | boolean;
}

function toElementProps(attributes: Readonly<Record<string, string>>): MarkupElementProps {
  const props: MarkupElementProps = {};
  for (const [name, value] of Object.entries(attributes)) {
    props[reactPropNames.get(name) ?? name] = booleanAttributes.has(name) ? true : value;
  }
  return props;
}

/** Whether an element sits inside a link, where an image shown as a link is plain text. */
const InLinkContext = createContext(false);

/** An image the `link` policy shows as a link to its source named by its text. */
function ImageLink({ attributes }: { attributes: Readonly<Record<string, string>> }) {
  const isInLink = use(InLinkContext);
  const { src, title } = attributes;
  const text = attributes.alt || src || '';
  if (isInLink || !src) return <span {...hooks.slot('image-link')}>{text}</span>;
  return (
    <UiLink className={hooks.slotClass('image-link')} href={src} title={title}>
      {text}
    </UiLink>
  );
}

const childrenOf = (node: HtmlNode) => (node.type === 'text' ? undefined : node.children);
const childrenOfDiv = (node: HtmlNode) =>
  node.type !== 'text' && node.tag === 'div' ? node.children : undefined;

/** The text of a task item's first paragraph, which names its checkbox. */
function taskLabel(item: HtmlElementNode): string {
  for (const node of walkTree(item.children, childrenOfDiv)) {
    if (node.type !== 'text' && node.tag === 'p') return textOf(node);
  }
  return '';
}

function textOf(element: HtmlElementNode): string {
  let text = '';
  for (const node of walkTree(element.children, childrenOf)) {
    if (node.type === 'text') text += node.text;
  }
  return text.trim();
}

const isTaskItem = (element: HtmlElementNode) =>
  element.tag === 'li' && element.attributes['data-type'] === 'taskItem';

/** A task item the rich text editor wrote: a read-only checkbox named by its first paragraph. */
function renderTask(element: HtmlElementNode, children: ReactNode): ReactNode {
  const checked = element.attributes['data-checked'] === 'true';
  return (
    <li {...toElementProps(element.attributes)} {...hooks.slot('task')}>
      <Checkbox size="sm" isReadOnly isSelected={checked} aria-label={taskLabel(element)} />
      {children}
    </li>
  );
}

function renderDefaultElement(
  element: HtmlElementNode,
  children: ReactNode,
  images: MarkupImagePolicy,
): ReactNode {
  const props = toElementProps(element.attributes);
  const { href } = element.attributes;
  if (element.tag === 'a' && href !== undefined) {
    return (
      <InLinkContext value>
        <UiLink {...props} href={href}>
          {children}
        </UiLink>
      </InLinkContext>
    );
  }
  if (element.tag === 'img' && images === 'link')
    return <ImageLink attributes={element.attributes} />;
  if (isTaskItem(element)) return renderTask(element, children);
  // Content attributes a host's policy keeps (`referrerpolicy`, `loading`) override the defaults.
  const elementProps = element.tag === 'img' ? { ...untrustedImageProps, ...props } : props;
  return createElement(
    element.tag,
    elementProps,
    ...(element.children.length > 0 ? [children] : []),
  );
}

type ElementRenderer = HtmlMarkupProps['renderElement'];

function renderNodes(
  nodes: readonly HtmlNode[],
  renderElement: ElementRenderer,
  images: MarkupImagePolicy,
): ReactNode[] {
  return mapTreeToDepth<HtmlNode, ReactNode>(nodes, {
    getChildren: (node) => (node.type === 'element' ? node.children : undefined),
    transform: (node, children, index) => {
      if (node.type === 'text') return <TextMatch key={index}>{node.text}</TextMatch>;
      const custom = renderElement?.(node, children);
      return (
        <Fragment key={index}>
          {custom === undefined ? renderDefaultElement(node, children, images) : custom}
        </Fragment>
      );
    },
    maxDepth: maxMarkupDepth,
  });
}

/**
 * Renders an HTML fragment through an allowlist sanitizer as React elements, never through
 * innerHTML. Links render through the provider's link renderer; text through `TextMatch`.
 */
export function HtmlMarkup({
  ref,
  markup,
  policy = defaultHtmlPolicy,
  images = 'show',
  renderElement,
  className,
  id,
  ...rest
}: HtmlMarkupProps) {
  const nodes = useMemo(() => sanitizeHtml(markup, policy), [markup, policy]);
  const content = useMemo(
    () => renderNodes(nodes, renderElement, images),
    [nodes, renderElement, images],
  );
  return (
    <div ref={ref} {...hooks.root({ className, props: rest })} id={id}>
      {content}
    </div>
  );
}
