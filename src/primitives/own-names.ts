'use client';

// Dialogs and sections named by their own headings. React Aria 3.53 keeps the id of such a heading
// only while the script's document finds it, so in a shadow root, a frame or a popup window they
// had no name. There these take an id of their own (UIC-PORTAL-1.7).

import {
  type ComponentProps,
  createContext,
  createElement,
  type ReactElement,
  type ReactNode,
  type RefAttributes,
  useContext,
  useId,
  useLayoutEffect,
  useState,
} from 'react';
import {
  Dialog as AriaDialog,
  type DialogProps,
  GridListHeader as AriaGridListHeader,
  GridListSection as AriaGridListSection,
  type GridListSectionProps,
  HeadingContext,
  TreeSection as AriaTreeSection,
} from 'react-aria-components';
import { getTreeRoot } from '../utils/owner-window.js';

/** Gives the dialog's title an id outside the script's document, and reports it. */
function OwnTitle({
  onTitle,
  children,
}: {
  onTitle: (id: string | undefined) => void;
  children?: ReactNode;
}): ReactElement {
  const ownId = useId();
  const [title, setTitle] = useState<HTMLHeadingElement | null>(null);
  const context = useContext(HeadingContext);
  const slots = context && 'slots' in context ? context.slots : undefined;
  const slot = slots?.['title'];
  const isElsewhere = title !== null && getTreeRoot(title) !== document;
  const titleId = isElsewhere ? (slot?.id ?? ownId) : slot?.id;
  useLayoutEffect(() => {
    onTitle(isElsewhere ? title.id || ownId : undefined);
  });
  const value = { slots: { ...slots, title: { ...slot, id: titleId, ref: setTitle } } };
  return createElement(HeadingContext, { value }, children);
}

/** React Aria's `Dialog`, named by its title in every tree. */
export function Dialog({
  children,
  'aria-labelledby': labelledBy,
  ...props
}: DialogProps & RefAttributes<HTMLElement>): ReactElement {
  const [titleId, setTitleId] = useState<string>();
  const named: DialogProps = {
    ...props,
    'aria-labelledby': labelledBy ?? titleId,
    // A function, since content may ask for the dialog's `close`.
    children: (values) => {
      const content = typeof children === 'function' ? children(values) : children;
      return createElement(OwnTitle, { onTitle: setTitleId }, content);
    },
  };
  return createElement(AriaDialog, named);
}

/** The id a section's header takes when React Aria gives the section no name. */
const HeaderIdContext = createContext<string | undefined>(undefined);

function NamedSection(props: ComponentProps<'div'>): ReactElement {
  const headerId = useId();
  const { 'aria-label': label, 'aria-labelledby': labelledBy = label ? undefined : headerId } =
    props;
  const section = createElement('div', { ...props, 'aria-labelledby': labelledBy });
  return createElement(HeaderIdContext, { value: headerId }, section);
}

function NamingHeader(props: ComponentProps<'div'>): ReactElement {
  const headerId = useContext(HeaderIdContext);
  return createElement('div', { id: headerId, ...props });
}

const renderSection = (props: ComponentProps<'div'>) => createElement(NamedSection, props);
const renderHeader = (props: ComponentProps<'div'>) => createElement(NamingHeader, props);

/** React Aria's `GridListSection`, named by its header in every tree. */
export function GridListSection<T>(
  props: GridListSectionProps<T> & RefAttributes<HTMLDivElement>,
): ReactElement {
  return createElement(AriaGridListSection<T>, { ...props, render: renderSection });
}

/** React Aria's `TreeSection`, named by its header in every tree. */
export function TreeSection<T>(props: ComponentProps<typeof AriaTreeSection<T>>): ReactElement {
  return createElement(AriaTreeSection<T>, { ...props, render: renderSection });
}

/** React Aria's `GridListHeader`, which names its section in every tree; a tree's is the same. */
export function GridListHeader(props: ComponentProps<typeof AriaGridListHeader>): ReactElement {
  return createElement(AriaGridListHeader, { ...props, render: renderHeader });
}

/** A tree section's header is a grid list section's. */
export const TreeHeader = GridListHeader;
