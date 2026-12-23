import { useState } from 'react';
import { CommentComposer } from '../../src/components/comment-composer/comment-composer.js';
import { CommentThreadReply as FormattedReply } from '../../src/components/comment-thread/formatted/index.js';
import { CommentText, CommentThread } from '../../src/components/comment-thread/index.js';
import { LabSection } from './chrome/index.js';
import { agentComment, sampleImages, sampleUploadOnly } from './comment-image-samples.js';
import { sampleMentions } from './comment-mention-samples.js';
import { samplePicture } from './people-samples.js';

const maria = { name: 'Maria Santos', colorKey: 'maria' };
const agent = { name: 'Review agent', src: samplePicture, colorKey: 'agent' };

/** A composer with images whose sent text is listed below it, as the host would store it. */
function ImageComposer({
  id,
  withChooser,
  defaultValue,
}: {
  id: string;
  withChooser: boolean;
  defaultValue?: string;
}) {
  const [posted, setPosted] = useState<string[]>([]);
  return (
    <div>
      <CommentComposer
        label="Comment"
        images={withChooser ? sampleImages : sampleUploadOnly}
        mentions={withChooser ? sampleMentions : undefined}
        defaultValue={defaultValue}
        onSubmit={(text) => setPosted((list) => [...list, text])}
        data-lab-composer={id}
      />
      <ol data-lab-output={id}>
        {posted.map((text, index) => (
          <li key={index}>
            <pre>{text}</pre>
          </li>
        ))}
      </ol>
    </div>
  );
}

interface StoredComment {
  id: number;
  author: typeof maria | typeof agent;
  text: string;
  isEdited?: boolean;
}

/** A thread whose opening comment an agent wrote with laid-out images; replies take images too. */
function ImageThread() {
  const [comments, setComments] = useState<StoredComment[]>([
    { id: 1, author: agent, text: agentComment },
  ]);
  return (
    <CommentThread
      data-lab-thread="images"
      images={sampleImages}
      mentions={sampleMentions}
      reply={{
        onSubmit: (text) =>
          setComments((list) => [...list, { id: list.length + 1, author: maria, text }]),
      }}
    >
      {comments.map((comment) => (
        <FormattedReply
          key={comment.id}
          author={comment.author}
          time="2026-04-20T09:40:00"
          text={comment.text}
          isEdited={comment.isEdited}
          onEdit={
            comment.author === maria
              ? (text) =>
                  setComments((list) =>
                    list.map((entry) =>
                      entry.id === comment.id ? { ...entry, text, isEdited: true } : entry,
                    ),
                  )
              : undefined
          }
        />
      ))}
    </CommentThread>
  );
}

/** The composer's image sections. */
export function CommentComposerImageCases() {
  return (
    <>
      <LabSection
        title="Images"
        description="Paste an image, drop one in the text, or use the image button: Upload image opens the file chooser and Choose image adds two stored pictures. Images added from the button go on their own line, several in a row. Uploads take a second and a half; a file whose name holds fail fails with Retry. Open an image's menu to set its size (small, medium, full) or its description, or remove it. Send waits for the uploads and posts the Markdown listed below. Files over 5 MB or that are not images are refused with a note."
      >
        <ImageComposer id="images" withChooser />
      </LabSection>
      <LabSection
        title="Images without a picker"
        description="Without choose, the image button opens the file chooser directly. The draft starts with a stored image inside a sentence, one the host no longer has, and one whose address does not load; both show their descriptions."
      >
        <ImageComposer
          id="images-upload-only"
          withChooser={false}
          defaultValue={
            'See ![Valve symbol](asset:icon) here.\n![Lost scan](asset:gone) ![Damaged scan](asset:damaged)\n'
          }
        />
      </LabSection>
    </>
  );
}

/** The thread's image sections. */
export function CommentThreadImageCases() {
  return (
    <>
      <LabSection
        title="Images"
        description="An agent wrote the opening comment in Markdown: a screenshot at full width on its own line, two images sharing a line as a row, and a symbol and a small copy inside a sentence. Press an image to open it larger and step through the comment's images. Reply with pasted or uploaded images, then edit your reply to resize them."
      >
        <ImageThread />
      </LabSection>
      <LabSection
        title="Images without a host"
        description="The same text through CommentText without images shows each image's description as text, and an image the host cannot resolve, or whose address does not load, shows its description in a placeholder."
      >
        <dl data-lab-demo="image-text">
          <dt>without images</dt>
          <dd>
            <CommentText text={agentComment} />
          </dd>
          <dt>unresolved source</dt>
          <dd>
            <CommentText
              text={'Scan below:\n![Lost scan|medium](asset:gone)'}
              images={sampleImages}
            />
          </dd>
        </dl>
        <dl data-lab-demo="image-damaged">
          <dt>an address that does not load</dt>
          <dd>
            <CommentText
              text={
                '![Damaged scan|medium](asset:damaged) ![Orchard at dusk|small](asset:landscape)'
              }
              images={sampleImages}
            />
          </dd>
        </dl>
      </LabSection>
    </>
  );
}
