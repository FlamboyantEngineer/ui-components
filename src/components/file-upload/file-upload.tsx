'use client';

import { type ReactNode, type Ref, type RefObject, useId, useMemo, useRef } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, Key, RefProps, ReorderOptions } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import {
  attachmentStrings,
  commonStrings,
  contentStrings,
  fieldStrings,
} from '../../core/strings/index.js';
import { FileTrigger, useLocale } from '../../primitives/index.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { formatBytes } from '../../utils/format-bytes.js';
import { mergeRefs } from '../../utils/merge-props.js';
import { toErrorMessage } from '../../utils/to-error-message.js';
import { refuseFiles } from '../../utils/use-file-drop.js';
import { useRemovalFocus } from '../../utils/use-removal-focus.js';
import { useScopedLock, useScopedPause } from '../field/field.js';
import { InlineError } from '../inline-error/inline-error.js';
import { formatMetaLine } from '../meta-line/meta-line-text.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { nameFileKinds } from './file-kinds.js';
import type { FileRejection, FileRules } from './file-rules.js';
import { ButtonCommand, type CommandProps, DropZoneCommand } from './file-upload-drop.js';
import {
  FileUploadFiles,
  fileUploadHooks as hooks,
  type FileUploadItem,
} from './file-upload-files.js';
import { useFileForm } from './file-upload-form.js';
import { useFileIntake } from './file-upload-intake.js';
import type { FileUploadMove } from './file-upload-moves.js';
import { useFileReorder } from './file-upload-reorder.js';

/** `button` is one command among others; `dropzone` is a drop target that also offers Browse. */
export type FileUploadVariant = 'button' | 'dropzone';

export interface FileUploadProps
  extends
    RefProps<HTMLDivElement>,
    BaseProps,
    FileRules,
    Pick<AriaLabellingProps, 'aria-label' | 'aria-labelledby' | 'aria-describedby'> {
  /** The command's text: the button label, or the drop zone's title. */
  label: string;
  /** Takes several files at once from the chooser and a drop. */
  allowsMultiple?: boolean | undefined;
  /** Handles several offered files in single-file mode; `first` by default, or `reject` all. */
  multipleFileBehavior?: 'first' | 'reject' | undefined;
  /** The chooser picks a folder, and a dropped folder is read for its files; implies several files. */
  acceptDirectory?: boolean | undefined;
  /** Help below the command. Defaults to the accepted types and the size and count limits. */
  description?: ReactNode;
  /** Defaults to `button`. */
  variant?: FileUploadVariant | undefined;
  /** Receives the chosen or dropped files that pass the rules. */
  onSelect: (files: File[]) => void;
  /** Receives the chosen or dropped files that were refused, and why. */
  onReject?: ((rejections: FileRejection[]) => void) | undefined;
  /** Receives a dropped file or folder read failure; the offer is abandoned and its error shown. */
  onError?: ((cause: unknown) => void) | undefined;
  isDisabled?: boolean | undefined;
  /** Files to list below the command, with their upload progress or error. */
  files?: readonly FileUploadItem[] | undefined;
  /** Shows a remove button on each listed file. */
  onRemove?: ((id: Key) => void) | undefined;
  /**
   * Lets the reader reorder the listed files by their drag handles or Alt+ArrowUp and Alt+ArrowDown,
   * and reports each move to `onMove`. The upload never reorders `files` itself: apply the move and
   * re-render.
   */
  reorder?: Pick<ReorderOptions<FileUploadMove>, 'onMove'> | undefined;
  /** Submits the listed files' `file`s with a form under this name. */
  name?: string | undefined;
  /** The id of the native form the files belong to, wherever the upload sits. */
  form?: string | undefined;
  /** A form submit is refused while no file is listed. */
  isRequired?: boolean | undefined;
  /** Shows `errorMessage` and marks the upload invalid. */
  isInvalid?: boolean | undefined;
  /** Why the upload is invalid, shown while `isInvalid`. */
  errorMessage?: ReactNode;
  /**
   * Lists the files without the command and remove buttons, keeping their previews and actions.
   * Defaults to the read-only property panel around it; `false` keeps it usable there.
   */
  isReadOnly?: boolean | undefined;
  /** The button that opens the chooser (the drop zone's Browse button), for an owner that focuses it. */
  commandRef?: Ref<HTMLButtonElement> | undefined;
  /** The id of that button, for an owner's label that names it. `id` is the root's. */
  commandId?: string | undefined;
  /** Trailing actions of a listed file, such as open or download links. */
  renderFileActions?: ((file: FileUploadItem) => ReactNode) | undefined;
  /** Replaces the thumbnail of a listed file, such as with an audio or video player; nothing keeps it. */
  renderFilePreview?: ((file: FileUploadItem) => ReactNode) | undefined;
}

function defaultDescription(
  rules: FileRules,
  strings: TextOfModules<[typeof commonStrings, typeof contentStrings, typeof fieldStrings]>,
  locale: string,
): string {
  const size = rules.maxSize ? strings.fileSizeLimit(formatBytes(rules.maxSize, locale)) : '';
  const count = rules.maxFiles ? strings.fileCountLimit(rules.maxFiles) : '';
  return formatMetaLine([nameFileKinds(rules.acceptedFileTypes, strings), size, count]);
}

/** The most refused files the message names; more are counted by reason. */
const namedRefusals = 3;

/**
 * Each counted reason, with its provider string and its key in `rejectedFileNamed`. Files over the
 * file limit have no key: which of them were refused depends only on the order they came in, so they
 * are always counted.
 */
const countedReasons = [
  ['type', 'type', 'rejectedFileType'],
  ['size', 'size', 'rejectedFileSize'],
  ['min-size', 'small', 'rejectedFileSmall'],
  ['count', null, 'rejectedFileCount'],
  ['unchecked', 'unchecked', 'rejectedFileUnchecked'],
] as const;

/**
 * The refusal message: each reason's files by name when three or fewer were refused, else their
 * count (always the count for files over the file limit), then each file the owner's check refused with its message.
 */
function rejectionMessage(
  rejections: readonly FileRejection[],
  strings: TextOfModules<[typeof commonStrings, typeof contentStrings, typeof fieldStrings]>,
): string {
  const named = rejections.length <= namedRefusals;
  const counts = countedReasons.map(([reason, key, countString]) => {
    const names = rejections.flatMap((entry) => {
      if (!(entry.reason === reason)) return [];
      const { file } = entry;
      return [fileNameText(file.name)];
    });
    if (names.length === 0) return '';
    return named && key !== null
      ? strings.rejectedFileNamed(names, names.length, key)
      : strings[countString](names.length);
  });
  const reasons = rejections.flatMap(({ file, reason, message }) =>
    reason === 'invalid'
      ? [strings.rejectedFileReason(fileNameText(file.name), message ?? '')]
      : [],
  );
  return [...counts, ...reasons].filter(Boolean).join(' ');
}

/**
 * The command's props: its label and naming, its description (by default the accepted types and
 * limits) and error, the chooser and the intake, and its button ref, shared with the owner's.
 */
function useFileCommand(
  props: FileUploadProps,
  intake: ReturnType<typeof useFileIntake>,
  form: { error: boolean; errorId: string; commandRef: RefObject<HTMLButtonElement | null> },
): CommandProps {
  const { label, description, allowsMultiple, acceptDirectory = false } = props;
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  const { locale } = useLocale();
  const hintId = useId();
  const ownerRef = props.commandRef;
  const { commandRef } = form;
  const mergedRef = useMemo(() => mergeRefs(commandRef, ownerRef), [commandRef, ownerRef]);
  const hint = description ?? defaultDescription(props, strings, locale);
  return {
    label,
    naming: { 'aria-label': props['aria-label'], 'aria-labelledby': props['aria-labelledby'] },
    hint: hint ? (
      <span {...hooks.slot('description')} id={hintId}>
        {hint}
      </span>
    ) : null,
    describedBy:
      [hint && hintId, form.error && form.errorId, props['aria-describedby']]
        .filter(Boolean)
        .join(' ') || undefined,
    isDisabled: props.isDisabled ?? false,
    withChooser: (button) => (
      <FileTrigger
        acceptedFileTypes={props.acceptedFileTypes}
        allowsMultiple={allowsMultiple || acceptDirectory}
        acceptDirectory={acceptDirectory}
        onSelect={(list) => intake.receive(list ? Array.from(list) : [])}
      >
        {button}
      </FileTrigger>
    ),
    readDrop: intake.receive,
    isDragAcceptable: intake.isDragAcceptable,
    acceptDirectory,
    commandRef: mergedRef,
    commandId: props.commandId,
  };
}

const noFiles: readonly FileUploadItem[] = [];

interface FileUploadControlProps extends FileUploadProps {
  /** The id of the field label that names the list of files. */
  filesLabelledBy?: string | undefined;
  /** The owner's list identity when a composed control decorates the displayed rows. */
  listIdentity?: object | undefined;
  /** Adjacent field controls that need the capacity including files just handed on. */
  renderAfter?:
    ((capacity: { isFull: boolean; readIsFull: () => boolean }) => ReactNode) | undefined;
}

/**
 * The listed files' reordering while the owner takes moves and the files are editable, and the
 * status region that announces each move.
 */
function useUploadReorder(props: FileUploadProps, files: readonly FileUploadItem[]) {
  const { reorder: owner, isReadOnly } = props;
  const { reorder, announcement } = useFileReorder({
    files,
    onMove: (move) => owner?.onMove(move),
    isDisabled: props.isDisabled ?? false,
  });
  return {
    reorder: owner && !isReadOnly ? reorder : null,
    status: owner ? (
      <VisuallyHidden as="div" role="status">
        {announcement}
      </VisuallyHidden>
    ) : null,
  };
}

/**
 * Chooses files or folders from the system file chooser or by drag and drop, checks them against
 * the accepted types, the size and count limits and the caller's own check, and hands the accepted
 * ones to `onSelect`. Refusals are reported below the command and to `onReject`; a drag says
 * whether it would be accepted. Listed files show image thumbnails or type glyphs, the upload
 * progress and errors the host reports and the owner's actions, can be reordered by the reader,
 * and can take part in a form under `name`.
 */
export function FileUpload(props: FileUploadProps) {
  return <FileUploadControl {...props} />;
}

/** Names the file list: its own label, or the owner's label, which a read-only field points at it. */
function toFilesNaming(props: FileUploadControlProps, fallback: string) {
  return {
    label: fallback,
    labelledBy: props.filesLabelledBy,
    id: props.isReadOnly ? props.commandId : undefined,
  };
}

/**
 * The upload's props with the locks of its container, and those of its command and its files'
 * buttons: a paused upload keeps them drawn and takes nothing from them.
 */
function useUploadLock<P extends FileUploadProps>(given: P) {
  const { isDisabled, isReadOnly } = useScopedLock(given);
  const isPaused = useScopedPause(given.isReadOnly);
  const props = { ...given, isDisabled, isReadOnly: isReadOnly && !isPaused, isPaused };
  return { props, controls: { ...props, isDisabled: isDisabled || isPaused } };
}

/** Shares the upload control with FileField, whose displayed rows also reflect committed changes. */
export function FileUploadControl({ listIdentity, renderAfter, ...given }: FileUploadControlProps) {
  const { props, controls } = useUploadLock(given);
  const { isDisabled, isReadOnly } = props;
  const { ref } = props;
  const { variant = 'button', files = noFiles, className, id } = props;
  const strings = useText(attachmentStrings, commonStrings, contentStrings, fieldStrings);
  const { locale } = useLocale();
  const commandRef = useRef<HTMLButtonElement>(null);
  const intake = useFileIntake(props, { held: files.length, identity: listIdentity ?? files });
  const form = useFileForm({ ...props, files, commandRef });
  const command = useFileCommand(controls, intake, { ...form, commandRef });
  const removalFocus = useRemovalFocus(files, commandRef);
  const reordering = useUploadReorder(controls, files);
  const data = {
    variant,
    disabled: isDisabled,
    readonly: isReadOnly,
    required: props.isRequired,
    invalid: form.isInvalid,
  };
  const Command = variant === 'button' ? ButtonCommand : DropZoneCommand;
  return (
    <>
      <div
        ref={ref}
        {...hooks.root({ className, props, data })}
        id={id}
        onDragEnterCapture={intake.onDragEnter}
        onDragOver={controls.isDisabled ? refuseFiles : undefined}
      >
        {isReadOnly ? null : <Command {...command} />}
        {form.message}
        {(intake.readFailure !== null || intake.rejections.length > 0) && !isReadOnly ? (
          <InlineError className={hooks.slotClass('rejections')}>
            {intake.readFailure
              ? toErrorMessage(intake.readFailure.error, strings.actionFailed)
              : rejectionMessage(intake.rejections, strings)}
          </InlineError>
        ) : null}
        {files.length > 0 ? (
          <FileUploadFiles
            {...toFilesNaming(props, strings.attachmentList)}
            files={files}
            locale={locale}
            onRemove={isReadOnly ? undefined : props.onRemove}
            isDisabled={controls.isDisabled}
            removalFocus={removalFocus}
            reorder={reordering.reorder}
            renderFileActions={props.renderFileActions}
            renderFilePreview={props.renderFilePreview}
          />
        ) : null}
        {reordering.status}
        {form.input}
      </div>
      {renderAfter?.(intake)}
    </>
  );
}

export type { FileRejection, FileRejectionReason, FileValidator } from './file-rules.js';
export type { FileUploadChange, FileUploadItem } from './file-upload-files.js';
export { type FileUploadMove, moveFileUploadItem } from './file-upload-moves.js';
