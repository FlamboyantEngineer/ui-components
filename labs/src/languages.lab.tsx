import { useState } from 'react';
import { AvatarGroup } from '../../src/components/avatar-group/avatar-group.js';
import { CopyButton } from '../../src/components/copy-button/copy-button.js';
import { LoadMore } from '../../src/components/load-more/load-more.js';
import { Pagination } from '../../src/components/pagination/pagination.js';
import { ReactionBar } from '../../src/components/reaction-bar/reaction-bar.js';
import { RelativeTime } from '../../src/components/relative-time/relative-time.js';
import { SaveStatus } from '../../src/components/save-status/save-status.js';
import { SelectField } from '../../src/components/select-field/select-field.js';
// oxlint-disable-next-line import/no-namespace -- reads every export of the module, which is the point
import * as languages from '../../src/core/locales/index.js';
import { formatMessage } from '../../src/core/message-format.js';
import { UiProvider, useFormatMessage } from '../../src/core/provider.js';
import { defineTranslation } from '../../src/core/strings.js';
import { useStrings } from '../../src/core/use-strings.js';
import { LabSection, mountLab, namesOf, readChoice, StateMatrix } from './chrome/index.js';
import { samplePeople } from './people-samples.js';

type Language = keyof typeof languages;

const languageLocales: Record<Language, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  ja: 'ja-JP',
};

// Each language names itself, as a language menu does.
const languageOptions = [
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
  { id: 'es', label: 'Español' },
  { id: 'ja', label: '日本語' },
];

const languageNames = namesOf(languageLocales);

// A host's own messages, kept beside the library's in the same ICU format.
const guestMessages: Record<Language, string> = {
  en: '{count, plural, one {# guest} other {# guests}} at the table: {names}',
  fr: '{count, plural, one {# invité} other {# invités}} à table : {names}',
  es: '{count, plural, one {# invitado} other {# invitados}} en la mesa: {names}',
  ja: 'テーブルのゲスト {count} 人: {names}',
};

const guests = ['Ana', 'Ben', 'Chloé'];

const reactions = [
  { emoji: '👍', people: ['Maria Santos', 'Jon Berg', 'Lena Ortiz'], isReacted: true },
  { emoji: '🎉', count: 4, people: ['Sam Okafor'] },
];

const fixedNow = () => new Date('2026-03-12T12:00:00');

/** The text of one language for a message key, the same way components read it. */
function Counted({ count }: { count: number }) {
  const strings = useStrings();
  return (
    <>{`${strings.itemCount(count)} · ${strings.timelineAssignedTo(guests.slice(0, count))}`}</>
  );
}

function GuestLine({ language }: { language: Language }) {
  const format = useFormatMessage();
  return <>{format(guestMessages[language], { count: guests.length, names: guests })}</>;
}

/** A page of components that follows the language chosen in the menu, without a reload. */
function SwitchingPage() {
  const [language, setLanguage] = useState<Language>('en');
  const locale = languageLocales[language];
  return (
    <div data-lab-demo="switching">
      <SelectField
        label="Language"
        options={languageOptions}
        value={language}
        onChange={(key) => setLanguage(readChoice(namesOf(languages), key, language))}
        data-lab-field="language"
      />
      <UiProvider locale={locale} translation={languages[language]}>
        <div lang={locale} data-lab-output="page">
          <Pagination pageCount={12} defaultPage={4} />
          <p>
            <LoadMore remainingCount={1200} onLoadMore={() => undefined} />{' '}
            <CopyButton value="Sample text" />
          </p>
          <SaveStatus phase="error" onRetry={() => undefined} />
          <AvatarGroup people={samplePeople} maxVisible={3} />
          <ReactionBar reactions={reactions} maxNames={2} />
          <p>
            <RelativeTime value="2026-03-11T09:30:00" getNow={fixedNow} showTooltip={false} />
          </p>
          <p data-lab-output="host">
            <GuestLine language={language} />
          </p>
        </div>
      </UiProvider>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Switching on the fly"
      description="The menu swaps the provider’s messages and locale; every component below rereads its text."
    >
      <SwitchingPage />
    </LabSection>
    <LabSection
      title="Plurals and lists"
      description="Counts pick each language’s plural form, numbers group by locale and lists join with its own words."
    >
      <StateMatrix
        axes={{ count: ['1', '2', '3', '1200'], language: languageNames }}
        render={({ count, language }) => (
          <UiProvider locale={languageLocales[language]} translation={languages[language]}>
            <span lang={languageLocales[language]}>
              <Counted count={Number(count)} />
            </span>
          </UiProvider>
        )}
      />
    </LabSection>
    <LabSection
      title="Locale from the browser"
      description="A provider given French messages but no locale formats them in the locale the components use: the browser's here, or a host's own locale provider. Open the lab in a French browser and the count groups its digits the French way."
    >
      <UiProvider translation={languages.fr}>
        <span data-lab-output="browser-locale">
          <Counted count={1200} />
        </span>
      </UiProvider>
    </LabSection>
    <LabSection
      title="English text in another locale"
      description="A host that ships English only and formats in the reader's locale: plurals and list words follow the English text, numbers follow the locale."
    >
      <StateMatrix
        axes={{ count: ['0', '1', '2', '21', '1200'], locale: ['ru-RU', 'fr-FR'] }}
        render={({ count, locale }) => (
          <UiProvider locale={locale}>
            <span lang="en" data-lab-output={`english-${locale}-${count}`}>
              <Counted count={Number(count)} />
            </span>
          </UiProvider>
        )}
      />
    </LabSection>
    <LabSection title="Partial translations">
      <UiProvider
        translation={defineTranslation(languages.es.language, {
          timelineAssignedTo: languages.es.messages.timelineAssignedTo,
        })}
      >
        <UiProvider
          locale="fr-FR"
          translation={defineTranslation(languages.fr.language, {
            loadMore: languages.fr.messages.loadMore,
          })}
          messages={{ loadMoreWithRemaining: languages.fr.messages.loadMoreWithRemaining }}
        >
          <p data-lab-output="partial-translation">
            <Counted count={1200} />
          </p>
          <LoadMore remainingCount={1200} onLoadMore={() => undefined} />
        </UiProvider>
      </UiProvider>
    </LabSection>
    <LabSection title="Optional message values">
      <p>
        {formatMessage(
          'Filter [{count}] · {count, plural, =0 {No matches} one {# match} other {# matches}}',
          { count: null },
        )}
      </p>
    </LabSection>
  </>,
);
