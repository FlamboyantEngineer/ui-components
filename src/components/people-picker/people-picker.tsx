'use client';

import { memo, useCallback, useId, useMemo } from 'react';
import { createHooks, mergeClassNames } from '../../core/hooks.js';
import type { ControlSize, Key, ValueSelectionModeProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  fieldStrings,
  tableStrings,
} from '../../core/strings/index.js';
import { requireDefined } from '../../utils/require-defined.js';
import {
  loadRemotePage,
  type RemoteLoader,
  type RemotePage,
} from '../../utils/use-remote-search.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { Avatar, type AvatarIdentity, splitAvatarIdentity } from '../avatar/avatar.js';
import {
  ComboboxFieldOfEitherMode,
  type ComboboxFieldOfEitherModeProps,
  type ComboboxItem,
  type ComboboxLoader,
  type ComboboxOption,
  type ComboboxOptions,
  type ComboboxSelectionMode,
  type ComboboxValue,
} from '../combobox/combobox.js';
import type { FieldInputProps } from '../field/field.js';
import { UserIdentity, type UserIdentitySize } from '../user-identity/user-identity.js';

/** A person or a group the picker lists. */
export interface PeoplePickerPerson extends AvatarIdentity {
  id: Key;
  /** A secondary line: an email, a role, a group's member count. */
  description?: string | undefined;
  /** The person cannot be picked, for example an inactive account. */
  isDisabled?: boolean | undefined;
  /** Why a disabled person cannot be picked, shown in place of the description. */
  disabledReason?: string | undefined;
}

/** One page of a search's people; a `cursor` means another page follows. */
export type PeoplePickerPage = RemotePage<PeoplePickerPerson>;

/**
 * Fetches the people and groups matching the typed text, or with `cursor` the page after the one
 * that returned it; it should stop when `signal` aborts.
 */
export type PeoplePickerLoader = RemoteLoader<PeoplePickerPerson>;

/** The combobox options a people picker passes on. */
type PeoplePickerComboboxOptions = Pick<
  ComboboxOptions<ComboboxSelectionMode>,
  | 'placeholder'
  | 'searchDelay'
  | 'minSearchLength'
  | 'inputRef'
  | 'isOpen'
  | 'defaultOpen'
  | 'onOpenChange'
>;

interface PeoplePickerOptions extends PeoplePickerComboboxOptions {
  /** Field size. Defaults to `md`. */
  size?: Extract<ControlSize, 'sm' | 'md' | 'lg'> | undefined;
  /**
   * Searches people and groups as the reader types. It may be a new function on every render: the
   * latest one runs, and only `searchKey` starts a new search.
   */
  loadItems: PeoplePickerLoader;
  /** Names what `loadItems` searches: a new value clears learned people and searches an open list again. */
  searchKey?: Key | undefined;
  /** The person using the app, listed first before a search and marked wherever listed. */
  currentUser?: PeoplePickerPerson | undefined;
  /** People chosen recently, listed under a heading before a search. */
  recent?: readonly PeoplePickerPerson[] | undefined;
  /** People listed before a search without a heading, such as those a saved value holds, so their names show without a search. */
  knownPeople?: readonly PeoplePickerPerson[] | undefined;
}

/** One person by default, or multiple people with `selectionMode="multiple"`; the value is their ids. */
export type PeoplePickerProps<M extends ComboboxSelectionMode = 'single'> = {
  selectionMode?: M | undefined;
} & {
  [Mode in M]: PeoplePickerOptions &
    Omit<FieldInputProps<ComboboxValue<Mode>>, 'size'> &
    ValueSelectionModeProps<Mode>;
}[M];

const hooks = createHooks('people-picker', ['person', 'you', 'avatar']);

const identitySizes = { sm: 'xs', md: 'sm', lg: 'md' } as const satisfies Record<
  string,
  UserIdentitySize
>;

/** A person as an option: the name as label, and the avatar that the chip draws. */
function toOption(person: PeoplePickerPerson): ComboboxOption {
  const [identity] = splitAvatarIdentity(person);
  return {
    id: person.id,
    label: person.name,
    icon: <Avatar {...identity} size="xs" decorative className={hooks.slotClass('avatar')} />,
    isDisabled: person.isDisabled,
  };
}

type People = ReadonlyMap<Key, PeoplePickerPerson>;

const emptyDirectory: People = new Map();
const noPeople: readonly PeoplePickerPerson[] = [];

/** The caller's people by id; the current user wins over a known person, who wins over a recent one. */
function toGivenPeople({
  currentUser,
  knownPeople = [],
  recent = [],
}: Pick<PeoplePickerProps, 'currentUser' | 'knownPeople' | 'recent'>): People {
  const given = new Map<Key, PeoplePickerPerson>();
  for (const person of [...recent, ...knownPeople, ...(currentUser ? [currentUser] : [])]) {
    given.set(person.id, person);
  }
  return given;
}

/**
 * What the picker knows of each person: the copy the latest search returned, else the caller's.
 * A search's copy is the newest, so it stays until the directory changes. Every row, label, chip
 * and disabled state reads this one copy.
 */
function useKnownPeople(given: People, searchKey: Key | undefined) {
  const [found, setFound] = useStateFor(searchKey, emptyDirectory);
  const people = useMemo(() => new Map([...given, ...found]), [given, found]);
  const learn = useCallback(
    (page: readonly PeoplePickerPerson[]) => {
      setFound(new Map([...found, ...page.map((person) => [person.id, person] as const)]));
    },
    [found, setFound],
  );
  return { people, learn };
}

/**
 * The ids listed before a search, each once: the current user, the known people, then the recent
 * ones under a heading.
 */
function toIdleItems(
  sources: Pick<PeoplePickerProps, 'currentUser' | 'knownPeople' | 'recent'>,
  people: People,
  section: { id: string; label: string },
): ComboboxItem[] {
  const { currentUser, knownPeople = [], recent = [] } = sources;
  const option = (id: Key) => toOption(requireDefined(people.get(id)));
  const listed = new Set<Key>(currentUser ? [currentUser.id] : []);
  const isFirst = ({ id }: PeoplePickerPerson) => {
    if (listed.has(id)) return false;
    listed.add(id);
    return true;
  };
  const known = knownPeople.filter(isFirst);
  const others = recent.filter(isFirst);
  return [
    ...(currentUser ? [option(currentUser.id)] : []),
    ...known.map((person) => option(person.id)),
    ...(others.length > 0
      ? [{ ...section, options: others.map((person) => option(person.id)) }]
      : []),
  ];
}

/** The caller's loader as the combobox's, telling `learn` every person a search returns. */
function usePeopleSearch(
  loadItems: PeoplePickerLoader,
  learn: (found: readonly PeoplePickerPerson[]) => void,
) {
  return useCallback<ComboboxLoader>(
    async (query, signal, cursor) => {
      const page = await loadRemotePage(loadItems, { query, signal, cursor });
      if (!signal.aborted) learn(page.items);
      return { items: page.items.map(toOption), cursor: page.cursor };
    },
    [loadItems, learn],
  );
}

function PersonRow({
  person,
  isCurrent,
  size,
}: {
  person: PeoplePickerPerson;
  isCurrent: boolean;
  size: UserIdentitySize;
}) {
  const strings = useText(commonStrings, contentStrings, fieldStrings, tableStrings);
  const [identity, { description, isDisabled, disabledReason }] = splitAvatarIdentity(person);
  return (
    <UserIdentity
      {...identity}
      {...hooks.slot('person', { kind: identity.kind ?? 'person' })}
      size={size}
      description={isDisabled && disabledReason ? disabledReason : description}
      nameSuffix={
        isCurrent ? (
          <>
            {' '}
            <span {...hooks.slot('you')}>{strings.currentPerson}</span>
          </>
        ) : null
      }
    />
  );
}

function PeoplePickerContent<M extends ComboboxSelectionMode = 'single'>({
  loadItems,
  currentUser,
  recent = noPeople,
  knownPeople = noPeople,
  size = 'md',
  className,
  ...rest
}: PeoplePickerProps<M>) {
  const strings = useText(commonStrings, contentStrings, fieldStrings, tableStrings);
  const sectionId = useId();
  const given = useMemo(
    () => toGivenPeople({ currentUser, knownPeople, recent }),
    [currentUser, knownPeople, recent],
  );
  const { people, learn } = useKnownPeople(given, rest.searchKey);
  const load = usePeopleSearch(loadItems, learn);
  const knownOptions = useMemo(() => Array.from(people.values(), toOption), [people]);
  const current = currentUser ? people.get(currentUser.id) : undefined;
  // Everything downstream is memoized on the idle list's identity, so it changes only with its sources.
  const idleItems = useMemo(
    () =>
      toIdleItems({ currentUser, knownPeople, recent }, people, {
        id: sectionId,
        label: strings.recentPeople,
      }),
    [currentUser, knownPeople, recent, people, sectionId, strings.recentPeople],
  );
  const identitySize = identitySizes[size];
  const renderOption = useCallback(
    (option: ComboboxOption) => {
      const person = people.get(option.id);
      return person ? (
        <PersonRow person={person} isCurrent={person === current} size={identitySize} />
      ) : (
        option.label
      );
    },
    [people, current, identitySize],
  );
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the picker runs the field in mode M, as `selectionMode` says, so every value it reports has M's shape
  const field = rest as Omit<ComboboxFieldOfEitherModeProps, 'loadItems'>;
  return (
    <ComboboxFieldOfEitherMode
      {...field}
      className={mergeClassNames(hooks.className, className)}
      size={size}
      loadItems={load}
      items={idleItems}
      isSearchScoped
      knownOptions={knownOptions}
      renderOption={renderOption}
    />
  );
}

/**
 * A field for choosing one or more people or groups, on `ComboboxField`: it searches through `loadItems`
 * as the reader types, lists the current user, known and recent people before a search, draws each person
 * with `UserIdentity`, and shows chosen people of a multiple picker as chips with their avatars.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const PeoplePicker = /* @__PURE__ */ memo(PeoplePickerContent) as typeof PeoplePickerContent;
