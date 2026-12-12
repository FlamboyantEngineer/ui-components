import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Checkbox } from '../../src/components/checkbox/checkbox.js';
import { CommentThread, CommentThreadReply } from '../../src/components/comment-thread/index.js';
import { LabSection } from './chrome/index.js';

const author = { name: 'Maria Santos', colorKey: 'maria' };
const initialText = 'Fresh fruit';

export function CommentThreadMutationCases() {
  const [text, setText] = useState<string | null>(initialText);
  const [confirmsDelete, setConfirmsDelete] = useState(false);
  const [save, setSave] = useState<{ finish: () => void }>();
  const [deletion, setDeletion] = useState<{ finish: () => void; fail: () => void }>();

  const edit = (next: string) =>
    new Promise<void>((resolve) => {
      setSave({
        finish: () => {
          setText(next);
          setSave(undefined);
          resolve();
        },
      });
    });
  const remove = () => {
    if (confirmsDelete) return setText(null);
    return new Promise<void>((resolve, reject) => {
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
    });
  };
  return (
    <LabSection
      title="Save and delete"
      description="Edit the comment and press Save. Keep typing before choosing Finish save to keep the new draft. With confirmation off, choose Delete and reopen the menu to see the pending action. Finish or fail the deletion to see the result."
    >
      <Checkbox isSelected={confirmsDelete} onChange={setConfirmsDelete}>
        Confirm deletion
      </Checkbox>
      <CommentThread
        aria-label="Save and delete"
        data-lab-thread="mutations"
        confirmsDelete={confirmsDelete}
      >
        {text === null ? null : (
          <CommentThreadReply author={author} text={text} onEdit={edit} onDelete={remove} />
        )}
      </CommentThread>
      {save ? <Button onPress={save.finish}>Finish save</Button> : null}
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
