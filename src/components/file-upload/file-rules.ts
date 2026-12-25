// Which offered files a file upload accepts: by type, size, count and the caller's own check.

import { isAcceptedType } from '../../utils/is-accepted-type.js';
import { isThenable } from '../../utils/is-thenable.js';
import { requireDefined } from '../../utils/require-defined.js';

/** Why an offered file was refused; `unchecked` when `validateFile` failed (it threw or its promise rejected). */
export type FileRejectionReason = 'type' | 'size' | 'min-size' | 'count' | 'invalid' | 'unchecked';

/** An offered file the upload refused, and why. */
export interface FileRejection {
  file: File;
  reason: FileRejectionReason;
  /** The caller's message, for a file its `validateFile` refused. */
  message?: string | undefined;
}

/**
 * The caller's check of one offered file, given the files of the same offer accepted before it:
 * a message refuses the file. It may answer later, as a promise.
 */
export type FileValidator = (
  file: File,
  accepted: readonly File[],
) => string | null | undefined | Promise<string | null | undefined>;

export interface FileRules {
  /** Extensions (`.pdf`), MIME types (`image/png`) or MIME families (`image/*`). Any type without. */
  acceptedFileTypes?: readonly string[] | undefined;
  /** The largest accepted file, in bytes. No limit without. */
  maxSize?: number | undefined;
  /** The smallest accepted file, in bytes. No limit without. */
  minSize?: number | undefined;
  /** The most files the upload holds, counting the listed ones. No limit without. */
  maxFiles?: number | undefined;
  /** The caller's check of each file that passes the other rules. */
  validateFile?: FileValidator | undefined;
}

/** The accepted files of an offer and the refusals, in the order they were offered. */
export interface FilePartition {
  accepted: File[];
  rejections: FileRejection[];
}

type FileDecision = { file: File; reason?: undefined } | FileRejection;

interface FileIntakeCapacity {
  isCurrent(): boolean;
  readRemaining: () => number;
  /** While the intake is held, a promise for its release: the checked offer is settled after it. */
  waitForRelease?: (() => Promise<void> | null) | undefined;
  report(result: FilePartition): void;
}

/** A dragged item as the browser reports it before the drop: its kind and MIME type only. */
export interface DraggedItem {
  kind: string;
  type: string;
}

function checkFileRules(file: File, rules: FileRules): FileRejectionReason | null {
  const { acceptedFileTypes = [], maxSize, minSize } = rules;
  if (acceptedFileTypes.length > 0 && !isAcceptedType(file, acceptedFileTypes)) return 'type';
  if (maxSize !== undefined && maxSize > 0 && file.size > maxSize) return 'size';
  if (minSize !== undefined && file.size < minSize) return 'min-size';
  return null;
}

/** A verdict `validateFile` could not give: it threw. */
const unchecked = Symbol('unchecked');

/** Runs `validateFile` on one file, turning a throw into `unchecked` as a rejected promise is. */
function checkValidator(
  validate: FileValidator | undefined,
  file: File,
  getAccepted: () => File[],
): ReturnType<FileValidator> | undefined | typeof unchecked {
  try {
    return validate?.(file, getAccepted());
  } catch {
    return unchecked;
  }
}

/** Applies the current count limit after every other check has answered. */
function settleFiles(decisions: readonly FileDecision[], remaining: number): FilePartition {
  const partition: FilePartition = { accepted: [], rejections: [] };
  for (const decision of decisions) {
    if (decision.reason) partition.rejections.push(decision);
    else if (partition.accepted.length >= remaining) {
      partition.rejections.push({ file: decision.file, reason: 'count' });
    } else partition.accepted.push(decision.file);
  }
  return partition;
}

/**
 * Sorts offered files into the accepted ones and the refusals, keeping their order: a file must
 * match the types, fit the size limits, pass `validateFile` and fit within `maxFiles`, counting held
 * files. An upload supplies its live capacity and receives the verdict as soon as it is settled.
 * A validator failure refuses its file as `unchecked` and the other files are still sorted.
 */
export function partitionFiles(
  files: readonly File[],
  rules: FileRules,
  capacity: FileIntakeCapacity,
): FilePartition | Promise<FilePartition> {
  const approved: File[] = [];
  const decisions: FileDecision[] = [];
  const getAccepted = () => approved.slice(0, Math.max(0, Math.ceil(capacity.readRemaining())));
  const admit = (file: File, message: string | null | undefined) => {
    if (message) decisions.push({ file, reason: 'invalid', message });
    else {
      approved.push(file);
      decisions.push({ file });
    }
  };
  const settle = (): FilePartition | Promise<FilePartition> => {
    const release = capacity.waitForRelease?.();
    if (release) return release.then(settle);
    const result = settleFiles(decisions, capacity.readRemaining());
    capacity.report(result);
    return result;
  };
  const sortFrom = (index: number): FilePartition | Promise<FilePartition> => {
    for (let at = index; at < files.length; at += 1) {
      if (!capacity.isCurrent()) return { accepted: [], rejections: [] };
      const file = requireDefined(files[at]);
      const reason = checkFileRules(file, rules);
      if (reason) {
        decisions.push({ file, reason });
        continue;
      }
      const verdict = checkValidator(rules.validateFile, file, getAccepted);
      if (verdict === unchecked) decisions.push({ file, reason: 'unchecked' });
      else if (isThenable(verdict)) {
        return verdict.then(
          (message) => {
            admit(file, message);
            return sortFrom(at + 1);
          },
          () => {
            decisions.push({ file, reason: 'unchecked' });
            return sortFrom(at + 1);
          },
        );
      } else admit(file, verdict);
    }
    return settle();
  };
  return sortFrom(0);
}

/**
 * Whether dragged items would pass the rules a drag can check: the count against `maxFiles`, and
 * each MIME type against the MIME rules. Extensions, sizes and `validateFile` wait for the drop, so a
 * file they could refuse counts as passing.
 */
export function canAcceptDrag(
  items: readonly DraggedItem[],
  rules: FileRules,
  { held, behavior }: { held: number; behavior: 'all' | 'first' | 'reject' },
): boolean {
  const dragged = items.filter(({ kind }) => kind === 'file');
  if (behavior === 'reject' && dragged.length > 1) return false;
  const files = behavior === 'first' ? dragged.slice(0, 1) : dragged;
  if (rules.maxFiles !== undefined && held + files.length > rules.maxFiles) return false;
  const types = rules.acceptedFileTypes ?? [];
  if (types.length === 0 || types.some((entry) => entry.trim().startsWith('.'))) return true;
  return files.every(({ type }) => !type || isAcceptedType({ type }, types));
}
