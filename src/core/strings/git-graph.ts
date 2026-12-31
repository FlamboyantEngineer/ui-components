import { english } from '../locales/en/git-graph.js';
import { defineStrings } from '../message-format.js';
/** Strings of the Git graph and its dock panel segment. */
export interface GitGraphStrings {
  /** Names the menu that picks one of the open repositories. */
  gitGraphRepository: string;
  /** Names the menu that picks the branch whose history shows. */
  gitGraphBranch: string;
  /** The branch menu's choice that shows every branch. */
  gitGraphAllBranches: string;
  /** Heads the branch menu's local branches. */
  gitGraphLocalBranches: string;
  /** Heads the branch menu's remote branches. */
  gitGraphRemoteBranches: string;
  /** Reads the history again. */
  gitGraphRefresh: string;
  /** Shown while a repository has no commits to show. */
  gitGraphEmpty: string;
  /** Shown when the history could not be read. */
  gitGraphLoadFailed: string;
  /** Names a ref by its kind and name, for a reader who cannot see its glyph. */
  gitGraphRef: (kind: 'head' | 'branch' | 'remote' | 'tag', name: string) => string;
  /** Heads the people in a commit's card. */
  gitGraphContributors: string;
  /** Says after a name in a commit's card what else than authoring the person did. */
  gitGraphRoleNote: (role: 'coAuthor' | 'committer') => string;
  /** The absolute date after the relative one in a commit's card. */
  gitGraphDate: (date: string) => string;
  /** Names the button that copies a commit's full hash. */
  gitGraphCopyHash: string;
  /** How many files a commit changed. */
  gitGraphFilesChanged: (count: number) => string;
  /** How many lines a commit added. */
  gitGraphInsertions: (count: number) => string;
  /** How many lines a commit removed. */
  gitGraphDeletions: (count: number) => string;
  /** Names a merge commit's node for a reader who cannot see the graph. */
  gitGraphMerge: string;
  /** Names the separator above a dock panel segment. */
  resizeSegment: (segment: string) => string;
}

/** The module's text, with the message values each text function reads its arguments as. */
export const gitGraphStrings = defineStrings<GitGraphStrings>(english, {
  gitGraphRef: (kind, name) => ({ kind, name }),
  gitGraphRoleNote: (role) => ({ role }),
  gitGraphDate: (date) => ({ date }),
  gitGraphFilesChanged: (count) => ({ count }),
  gitGraphInsertions: (count) => ({ count }),
  gitGraphDeletions: (count) => ({ count }),
  resizeSegment: (segment) => ({ segment }),
});
