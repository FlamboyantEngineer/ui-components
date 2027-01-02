import { useState } from 'react';
import { ChatParts } from '../../src/components/chat/index.js';
import {
  type MessageComposerMessage,
  RichMessageComposer,
} from '../../src/components/message-composer/rich/index.js';
import { LabSection } from './chrome/index.js';
import { LabReadout } from './lab-output.js';

const draft: MessageComposerMessage = {
  text: 'The notes are at www.example.com/notes and the plan at https://example.org/plan',
  tokens: [],
};

/** A composer with webLinks: pasted addresses become chips, the draft's open from a button. */
function WebLinkComposer() {
  const [sent, setSent] = useState<MessageComposerMessage | null>(null);
  const [opened, setOpened] = useState('');
  return (
    <div data-lab-demo="composer-web-links" style={{ display: 'grid', gap: 12, maxWidth: 520 }}>
      <RichMessageComposer
        aria-label="Message with links"
        webLinks
        defaultValue={draft}
        onSubmit={setSent}
        onOpenLink={setOpened}
      />
      <LabReadout name="opened link" label="Opened link" value={opened} />
      {sent ? (
        <ChatParts parts={[{ type: 'text', text: sent.text, tokens: sent.tokens }]} webLinks />
      ) : null}
    </div>
  );
}

/** Web addresses in the rich composer and in the message it sends. */
export function ComposerWebLinksSection() {
  return (
    <LabSection
      title="Web addresses"
      description="With webLinks, an address in pasted text becomes a chip that opens it, and typed addresses stay text until the message is sent, where they are chips too (shown below after sending). Since a press in the text box edits, the button after the start controls opens the draft's one address, or lists several in a menu."
    >
      <WebLinkComposer />
    </LabSection>
  );
}
