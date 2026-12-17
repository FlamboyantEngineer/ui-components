import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Outline,
  type OutlineCurrentChange,
  type OutlineHeading,
} from '../../../src/components/outline/outline.js';

/** Every lab section's title (`LabSection`); a section inside another nests under it. */
const sectionTitles = '[data-lab-section] > h2';

/** Scroll gestures of the reader's own, which end the hold a followed entry puts on tracking. */
const gestures = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** The heading's depth: 1 for a top section, one more for each section it sits in. */
function levelOf(title: HTMLElement, content: HTMLElement): number {
  let level = 0;
  for (let node = title.parentElement; node && node !== content; node = node.parentElement) {
    if (node.hasAttribute('data-lab-section')) level += 1;
  }
  return Math.max(level, 1);
}

/** The lab's section titles in document order. */
export function readLabSections(content: HTMLElement): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  for (const title of content.querySelectorAll<HTMLElement>(sectionTitles)) {
    const label = title.textContent.trim();
    if (title.id && label) headings.push({ id: title.id, label, level: levelOf(title, content) });
  }
  return headings;
}

function sameHeadings(a: readonly OutlineHeading[], b: readonly OutlineHeading[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (heading, index) =>
        heading.id === b[index]?.id &&
        heading.label === b[index]?.label &&
        heading.level === b[index]?.level,
    )
  );
}

/** Where the sticky lab bar ends: the line headings scroll under. */
function chromeBottom(doc: Document): number {
  return Math.max(doc.getElementById('lab-chrome')?.getBoundingClientRect().bottom ?? 0, 0);
}

/**
 * The section being read as the page scrolls: the last one whose title reached the line just under
 * the lab bar, or the last section once the page is scrolled to its end.
 */
export function readCurrentSection(doc: Document, ids: readonly string[]): string | undefined {
  const page = doc.scrollingElement;
  const atEnd =
    page !== null &&
    page.scrollTop > 0 &&
    page.scrollHeight - page.clientHeight - page.scrollTop <= 1;
  if (atEnd) return ids.at(-1);
  const line = chromeBottom(doc) + 9;
  let current = ids[0];
  for (const id of ids) {
    const title = doc.getElementById(id);
    if (title && title.getBoundingClientRect().top <= line) current = id;
  }
  return current;
}

/** Follows the lab's sections as content mounts, changes or unmounts. */
function useLabSections(content: HTMLElement): OutlineHeading[] {
  const [headings, setHeadings] = useState<OutlineHeading[]>([]);
  useLayoutEffect(() => {
    const view = content.ownerDocument.defaultView;
    if (!view) return;
    const read = () => {
      const next = readLabSections(content);
      setHeadings((previous) => (sameHeadings(previous, next) ? previous : next));
    };
    read();
    let frame = 0;
    const observer = new view.MutationObserver(() => {
      if (frame) return;
      frame = view.requestAnimationFrame(() => {
        frame = 0;
        read();
      });
    });
    observer.observe(content, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      view.cancelAnimationFrame(frame);
    };
  }, [content]);
  return headings;
}

/**
 * Marks the section being read as the page scrolls. A followed entry stays marked while its reveal
 * scroll runs and until the reader scrolls on, so a section near the page's end keeps its mark.
 */
function useCurrentSection(headings: readonly OutlineHeading[]) {
  const [current, setCurrent] = useState<string | null>(null);
  const held = useRef(false);
  useEffect(() => {
    const ids = headings.map((heading) => heading.id);
    let frame = 0;
    const track = () => {
      frame = 0;
      if (held.current) return;
      setCurrent(readCurrentSection(document, ids) ?? null);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(track);
    };
    const release = () => {
      held.current = false;
    };
    track();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    for (const type of gestures) window.addEventListener(type, release, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      for (const type of gestures) window.removeEventListener(type, release, true);
    };
  }, [headings]);
  const onCurrentKeyChange = (id: string, details: OutlineCurrentChange) => {
    if (details.reason === 'follow') held.current = true;
    setCurrent(id);
  };
  return { current, onCurrentKeyChange };
}

/**
 * The lab's sections as an outline beside its content (`content`, the lab root): following an
 * entry scrolls its section under the lab bar, and the entry of the section being read is marked.
 * It is drawn into `host`, a container just before the lab root, so the lab root keeps its own children. A lab
 * with fewer than two sections shows none.
 */
export function LabOutline({ content, host }: { content: HTMLElement; host: HTMLElement }) {
  const headings = useLabSections(content);
  const { current, onCurrentKeyChange } = useCurrentSection(headings);
  if (headings.length < 2) return null;
  return createPortal(
    <aside data-lab-outline="">
      <Outline
        aria-label="Lab sections"
        headings={headings}
        currentKey={current}
        onCurrentKeyChange={onCurrentKeyChange}
      />
    </aside>,
    host,
  );
}
