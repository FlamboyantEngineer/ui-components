// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BROWSER_FLOOR,
  referenceStylesheetProblems,
} from '../scripts/lib/reference-stylesheet.mjs';
import { readManifest } from './manifest.js';
import { collectPackages } from './module-imports.js';

const manifest = readManifest();

describe('shipped reference stylesheet', () => {
  const required =
    '@layer ui-reference{.ui-field[data-density=compact]{} .ui-card[data-density=compact]{} .ui-button{}}';

  it('UIC-LABS-1.6 UIC-LABS-3.1 rejects the lab page rules and rules outside its layer', async () => {
    expect(referenceStylesheetProblems(required)).toEqual([]);
    const quoted = required + '@layer ui-reference{.a::before{content:"/*"}}';
    expect(referenceStylesheetProblems(quoted + '.ui-button{} /* end */')).toContain(
      'labs/build/reference.css does not sit in the ui-reference layer',
    );
    expect(referenceStylesheetProblems(required + '.ui-button{color:red}')).toContain(
      'labs/build/reference.css does not sit in the ui-reference layer',
    );
    expect(referenceStylesheetProblems(required + '@layer other{.ui-button{}}')).toContain(
      'labs/build/reference.css does not sit in the ui-reference layer',
    );
    expect(
      referenceStylesheetProblems(`${required} #lab-root{padding:0} [data-lab-cell] td{}`),
    ).toEqual([
      'labs/build/reference.css does not sit in the ui-reference layer',
      'labs/build/reference.css styles the lab page (#lab-root)',
      'labs/build/reference.css styles the lab page ([data-lab-cell)',
    ]);
    expect(referenceStylesheetProblems('.ui-button{} @layer ui-reference{}')).toContain(
      'labs/build/reference.css does not sit in the ui-reference layer',
    );
  });

  it('UIC-LABS-1.6 states the build target as the browserslist hosts read', async () => {
    expect(manifest.browserslist).toEqual(
      Object.entries(BROWSER_FLOOR).map(([browser, version]) => `${browser} >= ${version}`),
    );
  });

  it('UIC-SCROLL-REGION-3.3 supports the color-mix the layered scroll overview emits', async () => {
    // The first release of each engine with CSS color-mix().
    const colorMix = new Map<string, number>([
      ['chrome', 111],
      ['edge', 111],
      ['firefox', 113],
      ['safari', 16.2],
      ['ios_saf', 16.2],
    ]);
    for (const [browser, version] of Object.entries(BROWSER_FLOOR)) {
      expect(version).toBeGreaterThanOrEqual(colorMix.get(browser) ?? Infinity);
    }
  });

  it('UIC-LABS-1.6 uses only the selectors and values every floor browser supports', async () => {
    const partials = join(process.cwd(), 'labs/reference');
    const css = readdirSync(partials)
      .map((file) => readFileSync(join(partials, file), 'utf8'))
      .join('\n');
    // The first release of each engine with the feature. An unsupported selector or value drops its
    // whole selector list or declaration, so the floor has to carry every feature the sheet uses.
    const features: { pattern: RegExp; since: Record<string, number> }[] = [
      {
        pattern: /color-mix\(/,
        since: { chrome: 111, edge: 111, firefox: 113, safari: 16.2, ios_saf: 16.2 },
      },
      {
        pattern: /:has\(/,
        since: { chrome: 105, edge: 105, firefox: 121, safari: 15.4, ios_saf: 15.4 },
      },
      {
        pattern: /\bsubgrid\b/,
        since: { chrome: 117, edge: 117, firefox: 71, safari: 16, ios_saf: 16 },
      },
      {
        pattern: /@container\b/,
        since: { chrome: 105, edge: 105, firefox: 110, safari: 16, ios_saf: 16 },
      },
      {
        pattern: /:dir\(/,
        since: { chrome: 120, edge: 120, firefox: 49, safari: 16.4, ios_saf: 16.4 },
      },
    ];
    for (const { pattern, since } of features) {
      if (!pattern.test(css)) continue;
      for (const [browser, version] of Object.entries(BROWSER_FLOOR)) {
        expect(version, `${pattern.source} in ${browser}`).toBeGreaterThanOrEqual(
          since[browser] ?? Infinity,
        );
      }
    }
  });
});

describe('package manifest', () => {
  it('UIC-LABS-1.2 UIC-LABS-1.11 distributes runnable labs separately from the installed library', () => {
    expect(manifest.files.filter((entry) => entry.startsWith('labs'))).toEqual([
      'labs/build/reference.css',
      'labs/build/shadcn.css',
      'labs/build/fonts.css',
      'labs/build/vendor/fonts',
    ]);
    expect(manifest.files).toContain('dist');
    expect(manifest.scripts['pack:labs']).toBe('node scripts/pack-labs.mjs');
  });

  it('UIC-HOOKS-3.1 UIC-LABS-1.6 ships tree-shakeable ESM with effectful CSS and no styling dependency', () => {
    expect(manifest.sideEffects).toEqual(['**/*.css']);
    expect(manifest.exports['./*']).toEqual({
      types: './dist/components/*/index.d.ts',
      import: './dist/components/*/index.js',
      default: './dist/components/*/index.js',
    });
    // Resolvers that do not assert `import` (require(esm), Jest) fall through to `default`.
    for (const entry of Object.values(manifest.exports)) {
      if (typeof entry === 'string') continue;
      const conditions = entry;
      expect(Object.keys(conditions)).toEqual(['types', 'import', 'default']);
      expect(conditions.default).toBe(conditions.import);
    }
    const dependencies = [
      ...Object.keys(manifest.dependencies),
      ...Object.keys(manifest.peerDependencies),
    ];
    expect(
      dependencies.filter((name) =>
        /^(@heroui\/|tailwind|styled-components|@emotion\/|@stitches\/|@vanilla-extract\/)/.test(
          name,
        ),
      ),
    ).toEqual([]);
  });

  it('UIC-LABS-1.4 tags every exported build output with a manifest that builds nothing', () => {
    const release = readFileSync(join(process.cwd(), 'scripts/release.mjs'), 'utf8');
    expect(release).toContain(
      'REFERENCE_STYLESHEET, SHADCN_STYLESHEET, FONT_STYLESHEET, FONT_DIRECTORY',
    );
    expect(release).toContain('delete manifest.scripts.prepare;');
    expect(release).toMatch(/'origin\/main'/);
    for (const script of ['check-package.mjs', 'check-server-components.mjs', 'release.mjs']) {
      const source = readFileSync(join(process.cwd(), 'scripts', script), 'utf8');
      expect(source).toContain('packTarball(');
    }
    const npm = readFileSync(join(process.cwd(), 'tooling/lib/npm.mjs'), 'utf8');
    expect(npm).toContain("'--ignore-scripts'");
  });

  it('releases through git tags, not a registry, with React as the only required peer', () => {
    expect(manifest.private).toBe(true);
    expect(manifest.hasPublishConfig).toBe(false);
    const isOptional = (name: string) => manifest.peerDependenciesMeta?.[name]?.optional === true;
    expect(
      Object.keys(manifest.peerDependencies)
        .filter((name) => !isOptional(name))
        .sort(),
    ).toEqual(['react', 'react-dom']);
  });

  it('UIC-PRIMITIVES-2.4 exports entry points by rule, each name from one entry', () => {
    const secondary = Object.keys(manifest.exports).filter((key) =>
      /^\.\/[a-z-]+\/[a-z-]+$/.test(key),
    );
    expect(
      secondary.filter((key) => !key.startsWith('./chat/') && !key.startsWith('./tooling/')),
    ).toEqual([
      './button/group',
      './chart/sparkline',
      './text-diff/inline',
      './select-field/composed',
      './scroll-region/overview',
    ]);
    expect(manifest.exports['./utils']).toEqual({
      types: './dist/utils/index.d.ts',
      import: './dist/utils/index.js',
      default: './dist/utils/index.js',
    });
    const root = readFileSync(join(process.cwd(), 'src/index.ts'), 'utf8');
    // The root re-exports folder indexes only, and the chat parts, whose folder needs optional peers.
    const modules = [...root.matchAll(/from '\.\/components\/([^']+)'/g)].map((match) => match[1]);
    expect(
      modules.filter((path) => !path?.endsWith('/index.js') && !path?.startsWith('chat/')),
    ).toEqual([]);
    const core = readFileSync(join(process.cwd(), 'src/core/index.ts'), 'utf8');
    expect(core).not.toContain("'../utils/");
  });

  it('UIC-TESTING-1.1 exports the testing helpers with optional Testing Library peers', () => {
    expect(manifest.exports['./testing']).toEqual({
      types: './dist/testing/index.d.ts',
      import: './dist/testing/index.js',
      default: './dist/testing/index.js',
    });
    for (const name of ['@testing-library/dom', '@testing-library/user-event']) {
      expect(manifest.peerDependencies[name]).toBeDefined();
      expect(manifest.peerDependenciesMeta?.[name]?.optional).toBe(true);
    }
  });

  it('UIC-LABS-4.1 exports the lab bar from its own entry point', () => {
    expect(manifest.exports['./labs']).toEqual({
      types: './dist/labs/index.d.ts',
      import: './dist/labs/index.js',
      default: './dist/labs/index.js',
    });
  });

  it('UIC-LABS-4.3 ships the lab server as a command', () => {
    expect(manifest.bin).toMatchObject({ 'ui-components-labs': 'bin/serve-labs.mjs' });
    expect(manifest.files).toEqual(
      expect.arrayContaining(['bin/serve-labs.mjs', 'bin/lab-server.mjs']),
    );
  });

  it('UIC-PROVIDER-3.5 exports the shipped language files as modules and as JSON', () => {
    expect(manifest.exports['./locales']).toEqual({
      types: './dist/core/locales/index.d.ts',
      import: './dist/core/locales/index.js',
      default: './dist/core/locales/index.js',
    });
    expect(manifest.exports['./locales/*.json']).toBe('./dist/core/locales/*.json');
    expect(manifest.dependencies['intl-messageformat']).toBeDefined();
  });
});

describe('source maps', () => {
  it('UIC-LABS-1.5 ships the sources the maps point at, without their tests', () => {
    expect(manifest.files).toEqual(expect.arrayContaining(['dist', 'src', '!src/**/*.test.*']));
    expect(manifest.scripts['check:package']).toBe('node scripts/check-package.mjs');
  });
});

describe('Git branch install', () => {
  it('UIC-LABS-1.4 UIC-LABS-1.6 prepares the entry points and the reference stylesheet, not the labs', () => {
    // The prepare script builds only when npm prepares or packs the package, not after npm ci.
    expect(manifest.scripts.prepare).toBe('node scripts/prepare.mjs');
    const prepare = readFileSync(join(process.cwd(), 'scripts/prepare.mjs'), 'utf8');
    expect(prepare).toContain("['run', 'build:package']");
    expect(prepare).toContain('npm_package_resolved');
    expect(manifest.scripts['build:package']).toBe(
      'npm run build && node scripts/build-labs.mjs --reference',
    );
    expect(manifest.exports['./reference.css']).toBe('./labs/build/reference.css');
    expect(manifest.exports['./shadcn.css']).toBe('./labs/build/shadcn.css');
    expect(manifest.exports['./fonts.css']).toBe('./labs/build/fonts.css');
  });
});

describe('hosted CI', () => {
  const workflow = readFileSync(join(process.cwd(), '.github/workflows/ci.yml'), 'utf8');
  const checks = readFileSync(join(process.cwd(), 'scripts/check.mjs'), 'utf8');
  const installStart = workflow.indexOf('\n            install:');
  const installFilters = workflow.slice(installStart, workflow.indexOf('- uses:', installStart));

  it('UIC-PRIMITIVES-2.1 runs the shared gate list, which checks public types after the build', () => {
    expect(workflow).toMatch(/^\s+run: npm run check -- --skip lint --skip test$/m);
    expect(workflow).toMatch(/^\s+run: npm run lint -- --concurrency=2$/m);
    expect(workflow).toContain(
      'node scripts/unit-shards.mjs run --shards 3 --shard ${{ matrix.shard }}',
    );
    // The unit shards build nothing, so the tests of the built package run with the gates.
    expect(manifest.scripts.test).toBe('vitest run --exclude test/package-bundle.test.ts');
    expect(manifest.scripts['test:package']).toBe('vitest run test/package-bundle.test.ts');
    expect(checks.indexOf("'test:package'")).toBeGreaterThan(checks.indexOf("'build:labs'"));
    expect(workflow).toMatch(/^ {4}needs: \[reuse, gates, lint, unit\]$/m);
    const build = checks.indexOf("'build',");
    const publicTypes = checks.indexOf("'check:public-types'");
    expect(build).toBeGreaterThan(-1);
    expect(publicTypes).toBeGreaterThan(checks.indexOf('],', build));
  });

  it('UIC-LABS-1.4 installs from Git when the manifest, lockfile, build setup or entry points change', () => {
    expect(workflow).toContain('npm run check:git-install');
    for (const path of [
      'package.json',
      'package-lock.json',
      'tsconfig.build.json',
      'src/index.ts',
      'src/components/**/index.ts',
      'labs/reference.css',
      'labs/reference/**',
      'labs/shadcn.css',
      'labs/shadcn/**',
      'bin/**',
      'scripts/prepare.mjs',
      'scripts/copy-locales.mjs',
      'scripts/build-labs.mjs',
      'scripts/lib/**',
    ]) {
      expect(installFilters).toContain(`- ${path}\n`);
    }
  });

  it('UIC-LABS-1.4 installs from Git when a focused entry source changes', () => {
    for (const entry of Object.values(manifest.exports)) {
      const target = typeof entry === 'string' ? entry : entry.import;
      if (!target?.startsWith('./dist/components/') || target.includes('*')) continue;
      if (target.endsWith('/index.js')) continue;
      const source = target.replace('./dist/', 'src/').replace(/\.js$/, '.ts');
      const path = existsSync(source) ? source : `${source}x`;
      expect(installFilters, `Git-install filter for ${target}`).toContain(`- ${path}\n`);
    }
  });
});

describe('hosted lab browser suite', () => {
  const workflow = readFileSync(join(process.cwd(), '.github/workflows/ci.yml'), 'utf8');
  const job = (name: string) => {
    const start = workflow.indexOf(`\n  ${name}:\n`);
    const end = workflow.slice(start + 1).search(/\n {2}[a-z-]+:\n/);
    return end === -1 ? workflow.slice(start) : workflow.slice(start, start + 1 + end);
  };

  it('UIC-LABS-1.7 builds the labs in each browser job and shards Chromium by measured time', () => {
    const labs = job('labs');
    expect(labs).not.toContain('needs: labs-build');
    expect(labs).toContain('run: npm run build:labs');
    expect(labs).toContain(
      'node scripts/lab-shards.mjs plan --project chromium --shards 6 --shard ${{ matrix.shard }}',
    );
    expect(labs).toContain(
      'npx playwright test --project=chromium --test-list "$RUNNER_TEMP/shard.txt"',
    );
    for (let shard = 1; shard <= 6; shard += 1) {
      expect(labs).toContain(
        `{ name: chromium ${shard} of 6, browsers: chromium, shard: ${shard} }`,
      );
    }
    expect(labs).toContain(
      'npx playwright test --project=webkit --project=mobile-webkit --project=firefox',
    );
  });

  it("UIC-LABS-1.7 installs only each job's browsers and saves their system packages", () => {
    const action = readFileSync(
      join(process.cwd(), '.github/actions/playwright/action.yml'),
      'utf8',
    );
    expect(job('labs')).toContain('browsers: ${{ matrix.browsers }}');
    expect(job('server-components')).toContain('browsers: chromium');
    expect(action).toContain('path: ~/.cache/ms-playwright');
    expect(action).toContain(
      'key: playwright-${{ runner.os }}-${{ steps.playwright.outputs.version }}-${{ inputs.cache-name }}',
    );
    expect(action).toContain('${{ steps.playwright.outputs.image }}');
    expect(action).toContain('npx playwright install ${{ inputs.browsers }}');
    expect(action).toContain('npx playwright install-deps ${{ inputs.browsers }}');
    expect(action).toContain('apt-get install -y --no-download');
  });

  it('UIC-LABS-1.12 restores node_modules by the lockfile and reuses a passed run of the same tree', () => {
    const setup = readFileSync(join(process.cwd(), '.github/actions/setup/action.yml'), 'utf8');
    expect(setup).toContain("hashFiles('.nvmrc', 'package-lock.json')");
    expect(setup).toContain("if: steps.modules.outputs.cache-hit != 'true'");
    expect(setup).toContain('restore-keys: tool-cache-${{ runner.os }}-${{ github.job }}-');
    expect(workflow.match(/uses: \.\/\.github\/actions\/setup$/gm)?.length).toBe(6);
    expect(workflow).not.toContain('run: npm ci');
    expect(job('reuse')).toContain("if: github.event_name == 'push'");
    expect(job('reuse')).toContain('.tree.sha');
    expect(job('reuse')).toContain('event=pull_request&status=success');
    for (const name of ['gates', 'lint', 'unit', 'git-install', 'server-components', 'labs']) {
      expect(job(name), name).toContain("if: needs.reuse.outputs.passed != 'true'");
    }
    expect(job('check')).toContain('test "$REUSED" = true && exit 0');
  });

  it('UIC-LABS-1.7 records no traces, which a run would not keep', () => {
    expect(readFileSync(join(process.cwd(), 'playwright.config.ts'), 'utf8')).toContain(
      "trace: 'off'",
    );
  });
});

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

describe('repository workflows', () => {
  const workflows = [
    '.github/workflows/ci.yml',
    '.github/workflows/release.yml',
    '.github/actions/setup/action.yml',
    '.github/actions/playwright/action.yml',
  ];

  it('pins every action to a commit with its version in a comment', () => {
    for (const path of workflows) {
      const uses = [...read(path).matchAll(/uses: (\S+)(.*)$/gm)].filter(
        ([, action = '']) => !action.startsWith('./.github/actions/'),
      );
      expect(uses.length, path).toBeGreaterThan(0);
      for (const [, action = '', comment = ''] of uses) {
        expect(action, path).toMatch(/@[0-9a-f]{40}$/);
        expect(comment, `${path} ${action}`).toMatch(/^ # v\d+\.\d+\.\d+$/);
      }
    }
  });

  it('runs CI once per change and updates npm packages and actions weekly', () => {
    const ci = read('.github/workflows/ci.yml');
    expect(ci).toContain('branches: [dev, main]');
    expect(ci).not.toContain('github.event.pull_request.head.repo');
    const bot = read('.github/dependabot.yml');
    expect(bot).toContain('package-ecosystem: npm');
    expect(bot).toContain('package-ecosystem: github-actions');
  });

  it('UIC-LABS-1.2 attaches both archives to the release of a pushed tag', () => {
    const release = read('.github/workflows/release.yml');
    expect(release).toContain("tags: ['v*']");
    expect(release).toContain('npm pack --ignore-scripts');
    expect(release).toContain('npm run pack:labs');
    expect(release).toContain('gh release upload "$TAG" ./*.tgz --clobber');
  });
});

describe('optional rich-text peers', () => {
  const RICH_TEXT_PEER = /^(prosemirror-|@handlewithcare\/react-prosemirror|react-reconciler)/;
  const componentsDir = join(process.cwd(), 'src/components');
  /** Every component entry point the `./*` export serves, as its subpath. */
  const entries = readdirSync(componentsDir).flatMap((name) =>
    [name, `${name}/rich`, `${name}/kit`, `${name}/menus`, `${name}/formatted`].filter((entry) =>
      existsSync(join(componentsDir, entry, 'index.ts')),
    ),
  );

  it('UIC-MESSAGE-COMPOSER-4.1 are reached only from the rich text, rich composer, chat and comment mention entry points', () => {
    const needsPeers = entries.filter((entry) =>
      collectPackages(`src/components/${entry}/index.ts`).some((name) => RICH_TEXT_PEER.test(name)),
    );
    expect(needsPeers.sort()).toEqual([
      'chat',
      'comment-composer/rich',
      'message-composer/rich',
      'rich-text-editor',
      'rich-text-editor/kit',
    ]);
    for (const entry of ['src/index.ts', 'src/core/index.ts']) {
      expect(collectPackages(entry).filter((name) => RICH_TEXT_PEER.test(name))).toEqual([]);
    }
  });

  it('UIC-RICH-TEXT-EDITOR-13.6 serves the kit from an entry point that reaches only the model and state packages', () => {
    // prosemirror-state is imported for its types alone, so only prosemirror-model loads.
    expect(collectPackages('src/components/rich-text-editor/kit/index.ts')).toEqual([
      'prosemirror-model',
      'prosemirror-state',
    ]);
  });

  it('UIC-MESSAGE-COMPOSER-4.1 pins prosemirror-view exactly where the React view requires it', () => {
    const view = readManifest('node_modules/@handlewithcare/react-prosemirror/package.json');
    const required = view.peerDependencies['prosemirror-view'];
    expect(manifest.peerDependencies['prosemirror-view']).toBe(required);
    expect(manifest.devDependencies['prosemirror-view']).toBe(required);
  });
});

describe('optional math peer', () => {
  it('UIC-MATH-PREVIEW-1.5 reaches KaTeX only from the math-preview entry point, as an optional peer', () => {
    const componentsDir = join(process.cwd(), 'src/components');
    const needsKatex = readdirSync(componentsDir).filter(
      (name) =>
        existsSync(join(componentsDir, name, 'index.ts')) &&
        collectPackages(`src/components/${name}/index.ts`).includes('katex'),
    );
    expect(needsKatex).toEqual(['math-preview']);
    for (const entry of ['src/index.ts', 'src/core/index.ts']) {
      expect(collectPackages(entry)).not.toContain('katex');
    }
    expect(manifest.peerDependenciesMeta?.katex).toEqual({ optional: true });
  });
});
