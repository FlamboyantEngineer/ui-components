import { useState } from 'react';

import { Button } from '../../src/components/button/button.js';
import { CommentComposer } from '../../src/components/comment-composer/comment-composer.js';
import { CommentThread, CommentThreadReply } from '../../src/components/comment-thread/index.js';
import { CheckGlyph, CloseGlyph, LinkGlyph } from '../../src/core/glyphs.js';
import { LabSection } from './chrome/index.js';
import { LabReadout } from './lab-output.js';

const maria = { name: 'Maria Santos', colorKey: 'maria' };
const lena = { name: 'Lena Ortiz', colorKey: 'lena' };
const time = '2026-04-20T09:40:00';
const copyLink = [{ id: 'copy-link', label: 'Copy link', icon: LinkGlyph }];

/** A compact composer: one row, its buttons only while focused or holding a draft. */
function compactComposer(onSubmit: (text: string) => void) {
  return <CommentComposer label="Reply" minRows={1} actionsOnFocus onSubmit={onSubmit} />;
}

/** A proposed change's discussion, before anyone replies: its author, Accept and Reject. */
function ChangeDiscussion({ onAction }: { onAction: (action: string) => void }) {
  return (
    <CommentThread
      quote="tasting samples"
      author={lena}
      time={time}
      headerActions={
        <>
          <Button
            size="sm"
            variant="ghost"
            icon={CheckGlyph}
            label="Accept"
            tooltip="Accept"
            onPress={() => onAction('accepted')}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={CloseGlyph}
            label="Reject"
            tooltip="Reject"
            onPress={() => onAction('rejected')}
          />
        </>
      }
      menuItems={copyLink}
      onAction={(key) => onAction(String(key))}
      composer={compactComposer((text) => onAction(`replied "${text}"`))}
      data-lab-thread="change"
    />
  );
}

/** A discussion whose opening comment's menu and Reopen live in the header menu. */
function MenuThread({
  isSelected,
  onAction,
}: {
  isSelected: boolean;
  onAction: (action: string) => void;
}) {
  const [opening, setOpening] = useState('Ship the samples by Friday?');
  const [expanded, setExpanded] = useState(false);
  return (
    <CommentThread
      firstInMenu
      resolveInMenu
      isCollapsible
      isExpanded={expanded}
      onExpandedChange={setExpanded}
      quote={
        <details>
          <summary>Delivery details</summary>
          <span>Refrigerate on arrival.</span>
        </details>
      }
      composerVisibility="selected"
      isSelected={isSelected}
      defaultResolved={false}
      onResolvedChange={(isResolved) => onAction(isResolved ? 'resolved' : 'reopened')}
      menuItems={copyLink}
      onAction={(key) => onAction(String(key))}
      confirmsDelete={false}
      composer={compactComposer((text) => onAction(`replied "${text}"`))}
      data-lab-thread="menu"
    >
      <CommentThreadReply
        author={maria}
        text={opening}
        menuItems={[
          {
            type: 'section',
            id: 'opening',
            title: 'Opening comment',
            items: [{ id: 'copy-link', label: 'Copy comment link', isDisabled: !isSelected }],
          },
        ]}
        onAction={(key) => onAction(`${String(key)} on opening comment`)}
        onEdit={setOpening}
        onDelete={() => onAction('deleted the opening comment')}
      />
    </CommentThread>
  );
}

/** A thread being started, closed by its header button. */
function StartedThread({ onAction }: { onAction: (action: string) => void }) {
  return (
    <CommentThread
      quote="by Friday"
      onClose={() => onAction('closed the new thread')}
      composer={compactComposer((text) => onAction(`started "${text}"`))}
      data-lab-thread="started"
    />
  );
}

/** A reused surface switches discussions. Within a discussion the opener can change independently. */
function SwitchingThread({ onAction }: { onAction: (action: string) => void }) {
  const [delivery, setDelivery] = useState(true);
  const [swapped, setSwapped] = useState(false);
  const topic = delivery ? 'Delivery' : 'Packing';
  const first = { author: maria, text: delivery ? 'Can we send these Friday?' : 'Use two crates?' };
  const second = {
    author: lena,
    text: delivery ? 'Thursday works too.' : 'Three would be better.',
  };
  const comment = ({ author, text }: typeof first) => (
    <CommentThreadReply
      id={`discussion-${author.colorKey}`}
      author={author}
      text={text}
      onEdit={(next) => onAction(`edited ${author.name} in ${topic} to "${next}"`)}
      onDelete={() => onAction(`deleted ${author.name} in ${topic}`)}
    />
  );
  return (
    <>
      <Button size="sm" variant="secondary" onPress={() => setSwapped((value) => !value)}>
        Swap opening comment
      </Button>
      <Button size="sm" variant="secondary" onPress={() => setDelivery((value) => !value)}>
        Switch discussion
      </Button>
      <CommentThread
        threadKey={topic}
        quote={topic}
        firstInMenu
        aria-label={topic}
        data-lab-thread="switching"
        reply={{ onSubmit: (draft) => onAction(`replied in ${topic}: ${draft}`) }}
      >
        {comment(swapped ? second : first)}
        {comment(swapped ? first : second)}
      </CommentThread>
    </>
  );
}

/** Header controls, the header menu, a close button and compact composers. */
export function CommentThreadHeaderCases() {
  const [lastAction, setLastAction] = useState('none');
  const [isSelected, setIsSelected] = useState(false);
  return (
    <LabSection
      title="Header controls and menu"
      description="The first discussion offers Accept and Reject. In the second thread, choose Edit from More actions to expand the thread and edit the opening comment. Select the thread to enable Copy comment link and reveal its reply box. Resolve the thread to find Reopen in the same menu. The third thread has a close button. In the last thread, swap the opener during an edit to follow its draft, or switch discussions to start fresh."
    >
      <ChangeDiscussion onAction={setLastAction} />
      <Button size="sm" variant="secondary" onPress={() => setIsSelected((value) => !value)}>
        {isSelected ? 'Deselect' : 'Select'} the second thread
      </Button>
      <MenuThread isSelected={isSelected} onAction={setLastAction} />
      <StartedThread onAction={setLastAction} />
      <SwitchingThread onAction={setLastAction} />
      <LabReadout name="header-action" label="Last action" value={lastAction} />
    </LabSection>
  );
}
