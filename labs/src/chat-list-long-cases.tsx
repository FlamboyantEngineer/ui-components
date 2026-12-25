// Lists of more conversations than a page draws: only the rows in view are in the document.

import { useState } from 'react';
import { Chat, type ChatConversation, ChatList } from '../../src/components/chat/index.js';
import { Menu, MenuItem } from '../../src/components/menu/menu.js';
import { getNow, longConversations } from './chat-list-samples.js';
import { LabSection } from './chrome/index.js';

/** How many conversations each page adds to the first 90. */
const longPage = 105;

/** Hundreds of conversations to scroll, search, open, delete and page through. */
function LongListDemo() {
  const [shown, setShown] = useState(90);
  const [removed, setRemoved] = useState<readonly string[]>([]);
  const [selectedKey, setSelectedKey] = useState('long-60');
  const conversations = longConversations
    .slice(0, shown)
    .filter((conversation) => !removed.includes(conversation.id));
  const selected = longConversations.find((conversation) => conversation.id === selectedKey);
  return (
    <div data-lab-demo="long-list">
      <div style={{ height: 420, width: 360 }}>
        <ChatList
          heading="Every trip"
          conversations={conversations}
          selectedKey={selectedKey}
          onSelectionChange={setSelectedKey}
          showSearch
          getNow={getNow}
          showEdgeFades
          onLoadMore={
            shown < longConversations.length
              ? () => setShown((count) => count + longPage)
              : undefined
          }
          renderContextMenu={({ id }: ChatConversation) => (
            <Menu onAction={() => setRemoved((ids) => [...ids, id])}>
              <MenuItem id="delete">Delete</MenuItem>
            </Menu>
          )}
        />
      </div>
      <output data-lab-log="long-list">Open: {selected?.title ?? 'none'}</output>
    </div>
  );
}

/** A list whose last page takes it from 80 past 100 at once, as its Load more leaves. */
function LongLastPageDemo() {
  const [isWhole, setIsWhole] = useState(false);
  return (
    <div data-lab-demo="long-last-page" style={{ height: 420, width: 300 }}>
      <ChatList
        heading="Last page"
        conversations={longConversations.slice(0, isWhole ? 130 : 80)}
        getNow={getNow}
        onLoadMore={isWhole ? undefined : () => setIsWhole(true)}
      />
    </div>
  );
}

/** A chat whose history button opens a menu of hundreds of conversations. */
function LongHistoryDemo() {
  const [conversationId, setConversationId] = useState('long-140');
  const open = longConversations.find((conversation) => conversation.id === conversationId);
  return (
    <div data-lab-demo="long-history" style={{ height: 420, width: 360 }}>
      <Chat
        title={open?.title}
        conversationId={conversationId}
        messages={[]}
        participants={[{ id: 'sam', name: 'Sam', kind: 'person' }]}
        currentUserId="sam"
        getNow={getNow}
        historyMenu={longConversations}
        onHistorySelect={setConversationId}
      />
    </div>
  );
}

export function ChatListLongCases() {
  return (
    <LabSection
      title="Long lists"
      description="Above 100 conversations only the rows in view are drawn: Load more takes this list from 90 past 100, to 300. Arrow keys, Home, End, typing the start of a title and Tab to the selected conversation reach rows that are not drawn. The list beside it goes from 80 to all 130 with its last page: focus on Load more moves to the 80th. Last, a chat whose history button opens a menu of all 300."
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
        <LongListDemo />
        <LongLastPageDemo />
        <LongHistoryDemo />
      </div>
    </LabSection>
  );
}
