import { Activity, useCallback, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Checkbox } from '../../src/components/checkbox/checkbox.js';
import { CommentThread, CommentThreadReply } from '../../src/components/comment-thread/index.js';
import { LabSection } from './chrome/index.js';

const author = { name: 'Maria Santos', colorKey: 'maria' };
const initialText = 'Fresh fruit';

interface Pending {
  finish: () => void;
  fail: () => void;
}

export function CommentThreadMutationCases() {
  const [text, setText] = useState<string | null>(initialText);
  const [confirmsDelete, setConfirmsDelete] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [save, setSave] = useState<Pending>();
  const [deletion, setDeletion] = useState<Pending>();

  const edit = useCallback(
    (next: string) =>
      new Promise<void>((resolve, reject) => {
        setSave({
          finish: () => {
            setText(next);
            setSave(undefined);
            resolve();
          },
          fail: () => {
            setSave(undefined);
            reject(new Error('Save failed.'));
          },
        });
      }),
    [],
  );
  const remove = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        if (confirmsDelete) {
          window.setTimeout(() => reject(new Error('Delete failed.')), 2500);
          return;
        }
        setDeletion({
          finish: () => {
            setText(null);
            setDeletion(undefined);
            resolve();
          },
          fail: () => {
            setDeletion(undefined);
            reject(new Error('Delete failed.'));
          },
        });
      }),
    [confirmsDelete],
  );
  return (
    <LabSection
      title="Save and delete"
      description="Save an edit, keep typing or hide the thread, then finish or fail the save. Switch permissions while saving to check that other changes stay blocked. A confirmed deletion fails after 2.5 seconds. Dismiss the pending dialog to see the failure on the reply."
    >
      <Checkbox isSelected={confirmsDelete} onChange={setConfirmsDelete}>
        Confirm deletion
      </Checkbox>
      <Checkbox isSelected={hidden} onChange={setHidden}>
        Hide thread during save
      </Checkbox>
      <Checkbox isSelected={readOnly} onChange={setReadOnly}>
        Make comment read-only
      </Checkbox>
      <Activity mode={hidden ? 'hidden' : 'visible'}>
        <CommentThread
          aria-label="Save and delete"
          data-lab-thread="mutations"
          confirmsDelete={confirmsDelete}
          isReadOnly={readOnly}
        >
          {text === null ? null : (
            <CommentThreadReply author={author} text={text} onEdit={edit} onDelete={remove} />
          )}
        </CommentThread>
      </Activity>
      {save ? (
        <>
          <Button onPress={save.finish}>Finish save</Button>
          <Button onPress={save.fail}>Fail save</Button>
        </>
      ) : null}
      {deletion ? (
        <>
          <Button onPress={deletion.finish}>Finish delete</Button>
          <Button onPress={deletion.fail}>Fail delete</Button>
        </>
      ) : null}
      {text === null ? <Button onPress={() => setText(initialText)}>Restore comment</Button> : null}
    </LabSection>
  );
}
