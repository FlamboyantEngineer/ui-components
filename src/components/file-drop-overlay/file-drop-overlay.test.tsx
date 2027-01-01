import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { UploadGlyph } from '../../core/glyphs.js';
import { FileDropOverlay as RootFileDropOverlay } from '../../index.js';
import { FileDropOverlay } from './file-drop-overlay.js';

const file = new File(['a'], 'notes.txt', { type: 'text/plain' });

/** A drag event of the window, carrying `files` or only text. */
function drag(type: string, files: File[] | null): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const data = {
    types: files ? ['Files'] : ['text/plain'],
    files: files ?? [],
    dropEffect: 'none',
  };
  Object.defineProperty(event, 'dataTransfer', { value: data });
  Object.defineProperty(event, 'relatedTarget', { value: null });
  return event;
}

describe('FileDropOverlay', () => {
  it('UIC-FILE-DROP-OVERLAY-1.1 UIC-FILE-DROP-OVERLAY-1.2 shows its message while files are over the window and takes their drop', () => {
    const onDrop = vi.fn();
    const ref = createRef<HTMLDivElement>();
    render(
      <FileDropOverlay
        ref={ref}
        id="drops"
        message="Drop files to add them"
        description="Up to 10 MB each"
        icon={UploadGlyph}
        onDrop={onDrop}
      />,
    );
    const status = screen.getByRole('status');
    expect(status).toBe(ref.current);
    expect(status).toHaveAttribute('id', 'drops');
    expect(status).not.toHaveAttribute('data-shown');
    expect(status).toBeEmptyDOMElement();
    const over = drag('dragover', [file]);
    act(() => {
      window.dispatchEvent(over);
    });
    expect(over.defaultPrevented).toBe(true);
    expect(status).toHaveAttribute('data-shown', 'true');
    expect(status).toHaveTextContent('Drop files to add themUp to 10 MB each');
    expect(status.querySelector('.ui-file-drop-overlay__icon')).toBeInTheDocument();
    expectHooksMatchSpec(document.body, 'FILE-DROP-OVERLAY');
    const drop = drag('drop', [file]);
    act(() => {
      window.dispatchEvent(drop);
    });
    expect(drop.defaultPrevented).toBe(true);
    expect(onDrop).toHaveBeenCalledWith([file]);
    expect(status).not.toHaveAttribute('data-shown');
    expect(RootFileDropOverlay).toBe(FileDropOverlay);
  });

  it('UIC-FILE-DROP-OVERLAY-1.1 leaves a drop area its drag and drop, and drags without files alone', () => {
    const onDrop = vi.fn();
    render(
      <>
        <FileDropOverlay message="Drop here" onDrop={onDrop} />
        <div
          role="region"
          aria-label="Zone"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => event.preventDefault()}
        />
      </>,
    );
    const status = screen.getByRole('status');
    const zone = screen.getByRole('region', { name: 'Zone' });
    fireEvent(zone, drag('dragover', [file]));
    expect(status).not.toHaveAttribute('data-shown');
    fireEvent(zone, drag('drop', [file]));
    expect(onDrop).not.toHaveBeenCalled();
    const text = drag('dragover', null);
    act(() => {
      window.dispatchEvent(text);
    });
    expect(text.defaultPrevented).toBe(false);
    expect(status).not.toHaveAttribute('data-shown');
  });

  it('UIC-FILE-DROP-OVERLAY-1.1 hides when the drag leaves the window, and takes nothing while disabled', () => {
    const onDrop = vi.fn();
    const { rerender } = render(<FileDropOverlay message="Drop here" onDrop={onDrop} />);
    const status = screen.getByRole('status');
    act(() => {
      window.dispatchEvent(drag('dragenter', [file]));
    });
    expect(status).toHaveAttribute('data-shown', 'true');
    act(() => {
      window.dispatchEvent(drag('dragleave', [file]));
    });
    expect(status).not.toHaveAttribute('data-shown');
    rerender(<FileDropOverlay message="Drop here" onDrop={onDrop} isDisabled />);
    const over = drag('dragover', [file]);
    act(() => {
      window.dispatchEvent(over);
      window.dispatchEvent(drag('drop', [file]));
    });
    expect(over.defaultPrevented).toBe(false);
    expect(onDrop).not.toHaveBeenCalled();
  });
});
