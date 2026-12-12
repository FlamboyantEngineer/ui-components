import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Dialog } from '../../src/components/dialog/dialog.js';
import { LabOutput } from './lab-output.js';

/** A body with its own draft that counts how many times it mounted. */
function LetterBody({ onMount }: { onMount: () => void }) {
  const [draft, setDraft] = useState('');
  useEffect(onMount, [onMount]);
  return (
    <label>
      Letter <textarea rows={4} value={draft} onChange={(event) => setDraft(event.target.value)} />
    </label>
  );
}

/** A modal that keeps its body, and its draft, while closed. */
export function RetainedLetter() {
  const [open, setOpen] = useState(false);
  const [mounts, setMounts] = useState(0);
  const [previousClose, setPreviousClose] = useState<(() => void) | null>(null);
  const countMount = useCallback(() => setMounts((count) => count + 1), []);
  return (
    <div data-lab-demo="retained">
      <Button size="sm" onPress={() => setOpen(true)}>
        Write a letter
      </Button>
      <LabOutput name="Body mounts">{mounts}</LabOutput>
      <Dialog
        keepMounted
        isOpen={open}
        onOpenChange={setOpen}
        title="Letter"
        description="Save for later and reopen the letter. Finishing the earlier save leaves this draft open."
        showCloseButton
        isOutsideDismissDisabled={false}
        data-lab-modal="retained"
        primaryAction={{ label: 'Done', onPress: (close) => close() }}
      >
        {({ close }) => (
          <>
            <LetterBody onMount={countMount} />
            {previousClose ? (
              <Button
                onPress={() => {
                  previousClose();
                  setPreviousClose(null);
                }}
              >
                Finish earlier save
              </Button>
            ) : (
              <Button
                onPress={() => {
                  setPreviousClose(() => close);
                  close();
                }}
              >
                Save for later
              </Button>
            )}
          </>
        )}
      </Dialog>
    </div>
  );
}
