import { clamp } from './clamp.js';

/** The number of pages to offer: at least one, and one for a count that is not finite. */
export function toPageCount(pageCount: number): number {
  return Number.isFinite(pageCount) ? Math.max(1, Math.floor(pageCount)) : 1;
}

/** The requested page as a whole page in range; an unreadable number starts at the first. */
export function toCurrentPage(page: number, count: number): number {
  return Number.isNaN(page) ? 1 : clamp(Math.floor(page), 1, count);
}
