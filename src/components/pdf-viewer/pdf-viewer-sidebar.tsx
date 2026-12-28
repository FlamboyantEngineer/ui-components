'use client';

import { useMemo, useRef } from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings } from '../../core/strings/index.js';
import type { Key } from '../../primitives/index.js';
import { isSafeUrl } from '../../utils/safe-url.js';
import { PlainTabsList, Tabs, TabsContent, TabsTrigger } from '../tabs/tabs.js';
import { Tree } from '../tree/tree.js';
import type { PdfOutlineNode, PdfTextContent, PdfViewport } from './pdf-engine.js';
import {
  PdfViewerAttachmentList,
  type PdfViewerAttachmentListProps,
} from './pdf-viewer-attachments.js';
import { PdfViewerThumbnails } from './pdf-viewer-thumbnails.js';
import { pdfViewerHooks as hooks } from './styling-hooks.js';
import type { LoadedPdf } from './use-pdf-document.js';

export interface PdfViewerSidebarProps<
  V extends PdfViewport = PdfViewport,
  C extends PdfTextContent = PdfTextContent,
> {
  id?: string | undefined;
  width?: number | undefined;
  /** The open document as the reader turned it. */
  view: LoadedPdf<V, C>;
  currentPage: number;
  onPageChange: (pageIndex: number) => void;
  /** Sends the reader to a destination of the document. */
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- pdf.js destinations and actions are opaque values handed back to pdf.js.
  followDestination: (destination: unknown) => void;
  /** The files the document carries, with what opens and saves them. */
  attachments: PdfViewerAttachmentListProps;
}

/** An outline entry as a tree row: its id is its path of positions, unique in the tree. */
interface OutlineItem {
  id: string;
  node: PdfOutlineNode;
  children: OutlineItem[];
}

interface OutlineTree {
  items: OutlineItem[];
  byId: Map<Key, OutlineItem>;
  /** Entries the document opens expanded. */
  expanded: Key[];
}

function buildOutlineTree(nodes: readonly PdfOutlineNode[]): OutlineTree {
  const tree: OutlineTree = { items: [], byId: new Map(), expanded: [] };
  const toItems = (entries: readonly PdfOutlineNode[], path: string): OutlineItem[] =>
    entries.map((node, index) => {
      const id = `${path}${index}`;
      const item = { id, node, children: toItems(node.items, `${id}.`) };
      tree.byId.set(id, item);
      if ((node.count ?? 0) > 0 && item.children.length > 0) tree.expanded.push(id);
      return item;
    });
  tree.items = toItems(nodes, '');
  return tree;
}

/** The document's outline: choosing an entry goes to its destination or opens its web address. */
function PdfViewerOutline({
  outline,
  followDestination,
}: {
  outline: readonly PdfOutlineNode[];
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- pdf.js destinations and actions are opaque values handed back to pdf.js.
  followDestination: (destination: unknown) => void;
}) {
  const strings = useText(contentStrings);
  const tree = useMemo(() => buildOutlineTree(outline), [outline]);
  return (
    <Tree
      aria-label={strings.outline}
      className={hooks.slotClass('outline')}
      items={tree.items}
      getTextValue={(item) => item.node.title}
      defaultExpandedKeys={tree.expanded}
      onAction={(key) => {
        const node = tree.byId.get(key)?.node;
        // A new tab opens the same from any window, so the script's own opens it. An unsafe
        // address from the document (`javascript:`) opens nothing.
        if (node?.url) {
          // eslint-disable-next-line no-restricted-globals -- a new tab opens the same from any window
          if (isSafeUrl(node.url)) window.open(node.url, '_blank', 'noopener,noreferrer');
        } else if (node?.dest) followDestination(node.dest);
      }}
    />
  );
}

/**
 * The panel beside the pages: the pages as thumbnails, the document's outline when it has one,
 * which it then opens on, and the files it carries when it carries any.
 */
export function PdfViewerSidebar<V extends PdfViewport, C extends PdfTextContent>({
  id,
  width,
  view,
  currentPage,
  onPageChange,
  followDestination,
  attachments,
}: PdfViewerSidebarProps<V, C>) {
  const strings = useText(contentStrings);
  const hasOutline = view.outline.length > 0;
  const hasAttachments = attachments.attachments.length > 0;
  const disabledKeys = [
    ...(hasOutline ? [] : ['outline']),
    ...(hasAttachments ? [] : ['attachments']),
  ];
  const thumbnailsRef = useRef<HTMLDivElement | null>(null);
  return (
    <div {...hooks.slot('sidebar')} id={id} style={{ width }}>
      <Tabs
        size="sm"
        defaultSelectedKey={hasOutline ? 'outline' : 'pages'}
        disabledKeys={disabledKeys}
      >
        <PlainTabsList aria-label={strings.sidebar}>
          <TabsTrigger id="pages">{strings.pages}</TabsTrigger>
          <TabsTrigger id="outline">{strings.outline}</TabsTrigger>
          <TabsTrigger id="attachments">{strings.attachments}</TabsTrigger>
        </PlainTabsList>
        <TabsContent id="pages" ref={thumbnailsRef}>
          <PdfViewerThumbnails
            view={view}
            currentPage={currentPage}
            onPageChange={onPageChange}
            scrollerRef={thumbnailsRef}
          />
        </TabsContent>
        <TabsContent id="outline">
          <PdfViewerOutline outline={view.outline} followDestination={followDestination} />
        </TabsContent>
        <TabsContent id="attachments">
          <PdfViewerAttachmentList {...attachments} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
