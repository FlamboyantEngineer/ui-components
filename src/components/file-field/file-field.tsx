'use client';

import { memo, type ReactNode, useMemo } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { fieldStrings, tableStrings } from '../../core/strings/index.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import {
  Field,
  type FieldControlProps,
  FieldFormValue,
  type FieldInputProps,
  type FieldState,
  toAriaControlProps,
  useFieldControl,
  useScopedPause,
} from '../field/field.js';
import {
  FileUploadControl,
  type FileUploadItem,
  type FileUploadMove,
  type FileUploadProps,
  type FileUploadVariant,
  moveFileUploadItem,
} from '../file-upload/file-upload.js';
import { compareFileItems, type FileFieldItem, restoreFileItem } from './file-field-changes.js';
import {
  fileFieldHooks as hooks,
  RemovedFiles,
  renderFileFieldActions,
} from './file-field-parts.js';

export type { FileFieldItem } from './file-field-changes.js';

/** The upload's rules and reports the field hands on as they are: see `FileUpload`. */
type FileUploadRules = Pick<
  FileUploadProps,
  | 'acceptedFileTypes'
  | 'maxSize'
  | 'minSize'
  | 'validateFile'
  | 'multipleFileBehavior'
  | 'acceptDirectory'
  | 'onReject'
  | 'onError'
>;

export interface FileFieldProps extends FieldInputProps<FileFieldItem[]>, FileUploadRules {
  /** Receives the accepted files; the owner uploads them and adds the stored files to the value. */
  onSelect: (files: File[]) => void;
  /** The owner's uploads in flight or failed, listed after the value. */
  uploads?: readonly FileUploadItem[] | undefined;
  /** Removes an upload row: cancels the upload or dismisses its error. */
  onUploadRemove?: ((id: Key) => void) | undefined;
  /** Takes several files; without it the field holds one (unless `acceptDirectory`). */
  allowsMultiple?: boolean | undefined;
  /**
   * Lets the reader reorder the held files by their drag handles or Alt+ArrowUp and Alt+ArrowDown;
   * each move commits the value. Uploads stay after the held files.
   */
  allowsReordering?: boolean | undefined;
  /** Defaults to `button`. */
  variant?: FileUploadVariant | undefined;
  /**
   * The most files the field holds, counting the value and the uploads. Defaults to 1 without
   * `allowsMultiple` or `acceptDirectory`.
   */
  maxFiles?: number | undefined;
  /** Trailing actions of a held file, such as an open link, after its download link. */
  renderFileActions?: ((file: FileFieldItem) => ReactNode) | undefined;
  /** Replaces the thumbnail of a held file, such as with an audio or video player. */
  renderFilePreview?: ((file: FileFieldItem) => ReactNode) | undefined;
  /**
   * Leaves out the visible `Removed files` title, so the removed files stack right below the held
   * ones; the group keeps the title as its accessible name.
   */
  hideRemovedLabel?: boolean | undefined;
}

/**
 * The field's control props the upload takes: its naming, description and states, with the control
 * id on its command so the label names it. The field checks a required value itself.
 */
function toUploadControlProps(control: FieldControlProps) {
  const {
    id,
    isRequired: _required,
    'aria-errormessage': _message,
    validationBehavior: _behavior,
    ...props
  } = toAriaControlProps(control);
  return { ...props, commandId: id, filesLabelledBy: props['aria-labelledby'] };
}

/** Splits the rules the upload takes as they are from the field's other props. */
function takeUploadRules<P extends FileUploadRules>(props: P) {
  const {
    acceptedFileTypes,
    maxSize,
    minSize,
    validateFile,
    multipleFileBehavior,
    acceptDirectory,
    onReject,
    onError,
    ...rest
  } = props;
  const rules: FileUploadRules = {
    acceptedFileTypes,
    maxSize,
    minSize,
    validateFile,
    multipleFileBehavior,
    acceptDirectory,
    onReject,
    onError,
  };
  return { rules, rest };
}

/** Whether an upload is still running, so the field waits for it. */
function isUploading({ progress, error }: FileUploadItem): boolean {
  return !error && progress !== undefined && progress < 100;
}

/** A held file as the upload lists it, marked when an edit added it. */
function toUploadItem(item: FileFieldItem, added: ReadonlySet<Key> | undefined): FileUploadItem {
  const { id, name, size, type, previewUrl } = item;
  return { id, name, size, type, previewUrl, change: added?.has(id) ? 'added' : undefined };
}

type HeldFileRenderers = Pick<FileFieldProps, 'renderFileActions' | 'renderFilePreview'>;

const noUploads: readonly FileUploadItem[] = [];

/**
 * The upload's rows, marked against the committed value. Their intake identity depends only on
 * the held files and uploads, so changes to the committed value leave pending offers counted.
 */
function useUploadList(
  { value, committedValue, isDirty }: FieldState<FileFieldItem[]>,
  { uploads, isPaused }: { uploads: readonly FileUploadItem[]; isPaused: boolean },
) {
  // A paused field is locked, so never dirty, yet its rows stay as they are.
  const showsChanges = isDirty || isPaused;
  const changes = useMemo(
    () => (showsChanges ? compareFileItems(value, committedValue) : null),
    [value, committedValue, showsChanges],
  );
  const listIdentity = useShallowStable({ value, uploads });
  // Kept apart from the uploads, so a progress report leaves the held files' rows as they are.
  const held = useMemo(
    () => value.map((item) => toUploadItem(item, changes?.added)),
    [value, changes],
  );
  const files = useMemo(() => [...held, ...uploads], [held, uploads]);
  return { changes, files, listIdentity };
}

/** The held files by id, and the caller's renderers for their rows, kept while neither changes. */
function useHeldFiles(
  value: readonly FileFieldItem[],
  { renderFileActions, renderFilePreview }: HeldFileRenderers,
) {
  return useMemo(() => {
    const held = new Map(value.map((item) => [item.id, item]));
    const withHeld = (render: (item: FileFieldItem) => ReactNode) => (file: FileUploadItem) => {
      const item = held.get(file.id);
      return item ? render(item) : null;
    };
    return {
      held,
      renderFileActions: withHeld((item) => renderFileFieldActions(item, renderFileActions)),
      renderFilePreview: withHeld((item) => renderFilePreview?.(item)),
    };
  }, [value, renderFileActions, renderFilePreview]);
}

function FileFieldContent(all: FileFieldProps) {
  const { rules, rest: own } = takeUploadRules(all);
  const {
    onSelect,
    uploads = noUploads,
    onUploadRemove,
    allowsReordering = false,
    variant,
    renderFileActions,
    renderFilePreview,
    hideRemovedLabel = false,
    ...props
  } = own;
  const { allowsMultiple: _multiple, maxFiles: _maxFiles, ...fieldProps } = props;
  const allowsMultiple = Boolean(all.allowsMultiple || rules.acceptDirectory);
  const maxFiles = all.maxFiles ?? (allowsMultiple ? undefined : 1);
  const strings = useText(fieldStrings, tableStrings);
  const { state, field, rest } = useFieldControl(
    { ...fieldProps, isPending: Boolean(props.isPending) || uploads.some(isUploading) },
    { initialValue: [], emptyValue: [] },
  );
  const { value, committedValue } = state;
  const isPaused = useScopedPause(props.isReadOnly || undefined);
  const { changes, files, listIdentity } = useUploadList(state, { uploads, isPaused });
  const { held, ...renderers } = useHeldFiles(value, { renderFileActions, renderFilePreview });
  const apply = (next: FileFieldItem[]) => {
    state.setValue(next);
    state.commit();
  };
  const move = (step: FileUploadMove) => {
    if (held.has(step.key) && held.has(step.targetKey)) apply(moveFileUploadItem(value, step));
  };
  const remove = (id: Key) =>
    held.has(id) ? apply(value.filter((item) => item.id !== id)) : onUploadRemove?.(id);
  return (
    <Field {...field} {...hooks.root({ className: field.className })} state={state}>
      {(control) => (
        <>
          <FileUploadControl
            className={hooks.slotClass('upload')}
            label={allowsMultiple ? strings.addFiles : strings.addFile}
            variant={variant}
            {...rules}
            allowsMultiple={allowsMultiple}
            maxFiles={maxFiles}
            files={files}
            listIdentity={listIdentity}
            onSelect={onSelect}
            onRemove={remove}
            reorder={allowsReordering ? { onMove: move } : undefined}
            {...toUploadControlProps(control)}
            {...(isPaused ? { isReadOnly: undefined } : null)}
            commandRef={control.ref}
            {...renderers}
            renderAfter={({ isFull, readIsFull }) => (
              <RemovedFiles
                removed={changes?.removed ?? []}
                hideLabel={hideRemovedLabel}
                isDisabled={isFull || control.disabled || control.readOnly}
                onRestore={(item) => {
                  if (!readIsFull()) apply(restoreFileItem(value, committedValue, item));
                }}
              />
            )}
          />
          {rest.name ? (
            <FieldFormValue
              name={rest.name}
              value={value.map((item) => String(item.id))}
              isDisabled={control.disabled}
            />
          ) : null}
        </>
      )}
    </Field>
  );
}

/**
 * A field whose value is a list of stored files: the library's `FileUpload` chooses and checks new
 * files and hands them to the owner, who uploads them, reports the uploads in progress and adds the
 * stored files to the value. Each held file shows its preview or type glyph, its size, a download
 * link and a remove button; while the field is dirty, added files are marked and removed ones can
 * be put back. Running uploads make the field pending. It has the field base's label, validation,
 * dirty state, restore, undo and menu.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const FileField = /* @__PURE__ */ memo(FileFieldContent) as typeof FileFieldContent;
