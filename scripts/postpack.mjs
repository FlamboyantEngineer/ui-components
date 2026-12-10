#!/usr/bin/env node
// npm runs `postpack` after packing a checkout: the `gitHead` that `prepare` stamped into the
// manifest is in the tarball, and leaves the checkout's package.json (UIC-LABS-1.13).

import { removeGitHead } from './lib/git-head.mjs';
import { root } from './lib/root.mjs';

removeGitHead(root);
