'use client';

import { type FormEvent, memo, type ReactNode, useCallback, useMemo, useState } from 'react';
import { LinkGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import {
  contentStrings,
  fieldStrings,
  richTextStrings,
  tableStrings,
} from '../../core/strings/index.js';
import { UnlinkGlyph } from '../../core/text-glyphs.js';
import { defaultUrlSchemes, isSafeUrl } from '../../utils/safe-url.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { Button } from '../button/button.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { SelectListField } from '../select-field/select-field.js';
import { PlainTextField } from '../text-field/text-field.js';
import { type FormatItem, getBlockItems } from './format-items.js';
import type { RichTextCommand } from './rich-text-command.js';
import type { RichTextController } from './rich-text-controller.js';

interface FormatControlProps {
  controller: RichTextController;
}

interface OverlayControlProps extends FormatControlProps {
  /** The overlay's hook class. */
  className: string;
  /** Called after a command chosen in the overlay ran, to send focus back to the document. */
  onCommand: () => void;
}

function isToggle({ command }: FormatItem): boolean {
  return command.type === 'toggle-mark' || command.type === 'toggle-wrap';
}

interface FormatButtonProps {
  item: FormatItem;
  /** Whether a toggle's effect holds; `undefined` for a command that only runs. */
  isSelected: boolean | undefined;
  isDisabled: boolean;
  run: RichTextController['run'];
}

/** One command's button, drawn again only when its own state changes, not on every key. */
const FormatButton = /* @__PURE__ */ memo(function FormatButton({
  item,
  isSelected,
  isDisabled,
  run,
}: FormatButtonProps) {
  const onRun = () => run(item.command);
  return (
    <Button
      {...(isSelected === undefined ? { onPress: onRun } : { isSelected, onChange: onRun })}
      icon={item.icon}
      label={item.label}
      tooltip={item.label}
      shortcut={item.shortcut}
      size="sm"
      isDisabled={isDisabled}
      preventFocusOnPress
    />
  );
});

/**
 * Buttons for the commands the schema supports; marks, lists and the quote are toggle buttons,
 * pressed while their effect holds. A pointer press keeps focus, and the selection, in the
 * document. The caller keeps `items` between renders.
 */
export function FormatButtons({
  controller,
  items,
}: FormatControlProps & { items: readonly FormatItem[] }) {
  return items
    .filter((item) => controller.supports(item.command))
    .map((item) => (
      <FormatButton
        key={item.id}
        item={item}
        isSelected={isToggle(item) ? controller.isActive(item.command) : undefined}
        isDisabled={!controller.can(item.command)}
        run={controller.run}
      />
    ));
}

interface BlockTypeSelectProps extends OverlayControlProps {
  /** Draws an option as a preview of its block type instead of a glyph and its name. */
  renderPreview?: ((item: { id: string; label: string }) => ReactNode) | undefined;
}

interface BlockTypeFieldProps extends Pick<BlockTypeSelectProps, 'className' | 'renderPreview'> {
  items: readonly FormatItem[];
  value: string | null;
  isDisabled: boolean;
  onChange: (key: Key | null) => void;
}

/** The select itself, drawn again only when the block type at the selection changes. */
const BlockTypeField = /* @__PURE__ */ memo(function BlockTypeField({
  items,
  renderPreview,
  ...field
}: BlockTypeFieldProps) {
  const strings = useText(richTextStrings);
  return (
    <SelectListField
      {...field}
      size="sm"
      label={strings.blockType}
      labelLayout="control-only"
      placeholder={strings.blockType}
      options={items.map(({ id, label, icon }) => ({ id, label, icon }))}
      renderOption={
        renderPreview
          ? (option) => renderPreview({ id: String(option.id), label: option.label })
          : undefined
      }
      tracksChanges={false}
    />
  );
});

/**
 * The select of text block types; choosing one turns the selected blocks into it. The trigger
 * names the current type in plain text either way.
 */
export function BlockTypeSelect({
  controller,
  className,
  onCommand,
  renderPreview,
}: BlockTypeSelectProps) {
  const strings = useText(richTextStrings);
  const all = useMemo(() => getBlockItems(strings), [strings]);
  const items = useStableArray(all.filter((item) => controller.supports(item.command)));
  const { run } = controller;
  const choose = useCallback(
    (key: Key | null) => {
      const item = items.find((candidate) => candidate.id === key);
      if (item && run(item.command)) onCommand();
    },
    [items, run, onCommand],
  );
  return (
    <BlockTypeField
      className={className}
      renderPreview={renderPreview}
      items={items}
      value={items.find((item) => controller.isActive(item.command))?.id ?? null}
      isDisabled={!controller.isEditable}
      onChange={choose}
    />
  );
}

const schemePrefix = /^[a-z][a-z\d+.-]*:/i;
/** Schemes that digits may follow at once (`tel:911`): never the name of a host with a port. */
const knownSchemes = new Set([...defaultUrlSchemes, 'sms', 'data', 'javascript', 'vbscript']);
/** A host and port (`localhost:3000`, `example.org:8080/x`), which reads like a scheme but is not one. */
const hostAndPort = /^[a-z\d.-]+:\d+(?:[/?#]|$)/i;
/** An e-mail address without a scheme: one `@`, with no `/` before it. */
const emailAddress = /^[^@/\s]+@[^@/\s]+$/;

/**
 * The address a typed link points at: `www.example.org` reads as `https://www.example.org`, since
 * a reader typing a bare host means a web address, not a page beside this one, and so does a host
 * with a port (`localhost:3000`); `name@example.org` reads as `mailto:name@example.org`. An address
 * with a scheme, or a relative one (starting with `/`,
 * `#`, `?` or `.`), is kept as typed.
 */
function toLinkAddress(typed: string): string {
  const address = typed.trim();
  if (address === '' || /^[/#?.]/.test(address)) return address;
  const scheme = schemePrefix.exec(address)?.[0].slice(0, -1).toLowerCase();
  if (scheme !== undefined && (knownSchemes.has(scheme) || !hostAndPort.test(address)))
    return address;
  if (emailAddress.test(address)) return `mailto:${address}`;
  return `https://${address}`;
}

/** A sample address, to ask whether a link could go at the selection at all. */
const sampleLink: RichTextCommand = { type: 'set-link', href: 'https://example.org' };

/**
 * The link button, pressed on a link, and its popover: an address field that links the selection
 * (or inserts the address at a caret), and a button that removes the link.
 */
export function LinkButton({ controller, className, onCommand }: OverlayControlProps) {
  const strings = useText(contentStrings, fieldStrings, richTextStrings, tableStrings);
  const [isOpen, setOpen] = useState(false);
  const [address, setAddress] = useState('');
  if (isOpen && !controller.isEditable) setOpen(false);
  const href = toLinkAddress(address);
  const finish = (isDone: boolean) => {
    if (!isDone) return;
    setOpen(false);
    onCommand();
  };
  const apply = (event: FormEvent) => {
    // The popover is portaled out of the DOM but not out of React, whose submit event would
    // otherwise reach an ordinary form around the editor.
    event.preventDefault();
    event.stopPropagation();
    finish(controller.run({ type: 'set-link', href }));
  };
  return (
    <PopoverTrigger
      isOpen={isOpen && controller.isEditable}
      onOpenChange={(open) => {
        if (open) setAddress(controller.link ?? '');
        setOpen(open);
      }}
    >
      <Button
        icon={LinkGlyph}
        label={strings.link}
        tooltip={strings.link}
        size="sm"
        isSelected={controller.link !== null}
        isDisabled={
          !controller.isEditable || (controller.link === null && !controller.can(sampleLink))
        }
      />
      <Popover className={className} placement="bottom start" aria-label={strings.link}>
        <form onSubmit={apply}>
          <PlainTextField
            label={strings.linkAddress}
            inputMode="url"
            spellCheck={false}
            autoFocus
            value={address}
            onChange={setAddress}
            errorMessage={href && !isSafeUrl(href) ? strings.urlMismatch : undefined}
          />
          <Button type="submit" variant="primary" size="sm" isDisabled={!href || !isSafeUrl(href)}>
            {strings.apply}
          </Button>
          {controller.link === null ? null : (
            <Button
              size="sm"
              startIcon={UnlinkGlyph}
              onPress={() => finish(controller.run({ type: 'set-link', href: null }))}
            >
              {strings.removeLink}
            </Button>
          )}
        </form>
      </Popover>
    </PopoverTrigger>
  );
}
