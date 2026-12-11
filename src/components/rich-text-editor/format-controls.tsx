'use client';

import { type FormEvent, type ReactNode, useState } from 'react';
import { LinkGlyph, UnlinkGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import {
  contentStrings,
  fieldStrings,
  richTextStrings,
  tableStrings,
} from '../../core/strings/index.js';
import { isSafeUrl } from '../../utils/safe-url.js';
import { Button } from '../button/button.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { SelectField } from '../select-field/select-field.js';
import { TextField } from '../text-field/text-field.js';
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

/**
 * Buttons for the commands the schema supports; marks, lists and the quote are toggle buttons,
 * pressed while their effect holds. A pointer press keeps focus, and the selection, in the document.
 */
export function FormatButtons({ controller, items }: FormatControlProps & { items: FormatItem[] }) {
  return items
    .filter((item) => controller.supports(item.command))
    .map((item) => {
      const run = () => controller.run(item.command);
      const toggle = isToggle(item)
        ? { isSelected: controller.isActive(item.command), onChange: run }
        : { onPress: run };
      return (
        <Button
          key={item.id}
          {...toggle}
          icon={item.icon}
          label={item.label}
          tooltip={item.label}
          shortcut={item.shortcut}
          size="sm"
          isDisabled={!controller.can(item.command)}
          preventFocusOnPress
        />
      );
    });
}

interface BlockTypeSelectProps extends OverlayControlProps {
  /** Draws an option as a preview of its block type instead of a glyph and its name. */
  renderPreview?: ((item: { id: string; label: string }) => ReactNode) | undefined;
}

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
  const strings = useText(contentStrings, fieldStrings, richTextStrings, tableStrings);
  const items = getBlockItems(strings).filter((item) => controller.supports(item.command));
  const value = items.find((item) => controller.isActive(item.command))?.id ?? null;
  const choose = (key: Key | null) => {
    const item = items.find((candidate) => candidate.id === key);
    if (item && controller.run(item.command)) onCommand();
  };
  return (
    <SelectField
      size="sm"
      className={className}
      label={strings.blockType}
      labelLayout="control-only"
      placeholder={strings.blockType}
      options={items.map(({ id, label, icon }) => ({ id, label, icon }))}
      renderOption={
        renderPreview
          ? (option) => renderPreview({ id: String(option.id), label: option.label })
          : undefined
      }
      value={value}
      tracksChanges={false}
      onChange={choose}
      isDisabled={!controller.isEditable}
    />
  );
}

const schemePrefix = /^[a-z][a-z\d+.-]*:/i;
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
  if (schemePrefix.test(address) && !hostAndPort.test(address)) return address;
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
          <TextField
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
