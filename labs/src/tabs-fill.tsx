import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../src/components/tabs/tabs.js';

const sections = ['Start', 'North', 'South', 'Archive', 'Guide', 'East', 'West'];

export function LinkedTabs() {
  const [open, setOpen] = useState(true);
  return (
    <div data-lab-demo="linked-tabs">
      <Tabs>
        <TabsList
          aria-label="Documents"
          onAdd={() => setOpen(true)}
          onRemoveTabs={() => setOpen(false)}
        >
          {open && (
            <TabsTrigger id="draft" href="#draft">
              Draft
            </TabsTrigger>
          )}
          <TabsTrigger id="locked" isDisabled>
            Locked
          </TabsTrigger>
        </TabsList>
        {open && <TabsContent id="draft">A working draft.</TabsContent>}
        <TabsContent id="locked">Waiting for review.</TabsContent>
      </Tabs>
    </div>
  );
}

export function FillTabs() {
  const [pages, setPages] = useState(sections);
  const [last, setLast] = useState('All sections open');
  return (
    <div data-lab-demo="fill" style={{ maxWidth: 420 }}>
      <div style={{ display: 'flex', flexDirection: 'column', height: 200 }}>
        <Tabs layout="fill" defaultSelectedKey="North">
          <TabsList
            aria-label="Sections to read"
            overflow="menu"
            onRemoveTabs={({ type, keys }) => {
              setLast(`${type} — ${keys.join(', ')}`);
              setPages((open) => open.filter((page) => !keys.includes(page)));
            }}
          >
            {pages.map((page) => (
              <TabsTrigger
                key={page}
                id={page}
                isPinned={page === 'Start'}
                isRemovable={page !== 'Guide'}
                isDisabled={page === 'Archive'}
              >
                {page}
              </TabsTrigger>
            ))}
          </TabsList>
          {pages.map((page) => (
            <TabsContent id={page} key={page} shouldForceMount>
              {Array.from({ length: 20 }, (_, index) => (
                <div key={index}>
                  {page} · Reading note {index + 1}
                </div>
              ))}
            </TabsContent>
          ))}
        </Tabs>
      </div>
      <p data-lab-output="removal">{last}</p>
      <Button
        onPress={() => {
          setPages(sections);
          setLast('All sections open');
        }}
      >
        Restore sections
      </Button>
    </div>
  );
}
