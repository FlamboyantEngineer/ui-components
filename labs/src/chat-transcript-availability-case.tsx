import { Activity, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { ChatMessage, ChatTranscript } from '../../src/components/chat-transcript/index.js';
import { Checkbox } from '../../src/components/checkbox/checkbox.js';
import { Cluster } from '../../src/components/layout/layout.js';
import {
  LoadingCard,
  LoadingRegion,
} from '../../src/components/loading-overlay/loading-overlay.js';
import { AnnouncementEcho } from './chat-transcript-behaviour-samples.js';

/** Keep the transcript mounted as callbacks, loading and the entire conversation change. */
export function ChatTranscriptAvailabilityCase() {
  const [room, setRoom] = useState(1);
  const [notes, setNotes] = useState(0);
  const [hasHistory, setHistory] = useState(false);
  const [canLoad, setCanLoad] = useState(false);
  const [canReport, setCanReport] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [hidden, setHidden] = useState(false);
  const [covered, setCovered] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const id = `room-${room}`;
  const replace = () => {
    setRoom((current) => current + 1);
    setNotes(0);
    setReceipt('');
    setHistory(false);
    setCanLoad(false);
  };
  return (
    <AnnouncementEcho name="availability">
      <Cluster space="md">
        <Checkbox isSelected={canLoad} onChange={setCanLoad}>
          Enable history
        </Checkbox>
        <Checkbox isSelected={canReport} onChange={setCanReport}>
          Read receipts
        </Checkbox>
        <Checkbox isSelected={hidden} onChange={setHidden}>
          Hide chat
        </Checkbox>
        <Checkbox isSelected={covered} onChange={setCovered}>
          Cover chat
        </Checkbox>
        <Checkbox isSelected={blocked} onChange={setBlocked}>
          Block log
        </Checkbox>
      </Cluster>
      <Activity mode={hidden ? 'hidden' : 'visible'}>
        <LoadingRegion isLoading={covered} label="Loading room">
          <div style={{ height: 220 }}>
            <ChatTranscript
              aria-label={`Room ${room}`}
              data-lab-transcript="availability"
              hasOlder={!hasHistory}
              onLoadOlder={canLoad ? () => setHistory(true) : undefined}
              onRead={canReport ? (message) => setReceipt(message) : undefined}
              isTranscriptInert={blocked}
              transcriptOverlay={blocked && <LoadingCard label="Waiting for the log" />}
            >
              {hasHistory && <ChatMessage id={`${id}-history`}>Earlier ferry times</ChatMessage>}
              <ChatMessage id={`${id}-start`}>Welcome to room {room}</ChatMessage>
              {Array.from({ length: notes }, (_, index) => (
                <ChatMessage key={index} id={`${id}-note-${index + 1}`}>
                  Room {room} note {index + 1}
                </ChatMessage>
              ))}
            </ChatTranscript>
          </div>
        </LoadingRegion>
      </Activity>
      <Cluster space="md">
        <Button size="sm" onPress={() => setNotes((count) => count + 1)}>
          Receive a note
        </Button>
        <Button size="sm" onPress={replace}>
          Replace conversation
        </Button>
      </Cluster>
      <p data-lab-read="availability">Latest receipt: {receipt || 'none'}</p>
    </AnnouncementEcho>
  );
}
