// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

// Probe files are not on disk, so the type-aware rules, which need the TypeScript program, are off.
const eslint = new ESLint({
  cwd: process.cwd(),
  overrideConfig: tseslint.configs.disableTypeChecked,
});

async function ruleIds(code: string, filePath = 'src/components/probe/probe.tsx') {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((message) => message.ruleId);
}

const importProbe = (path: string) => `import { probe } from '../${path}';\nexport { probe };\n`;

const importLabProbe = (path: string) =>
  `import { Probe } from '../../src/components/${path}';\nexport { Probe };\n`;

const importLabNames = (names: string, path: string) =>
  `import { ${names} } from '../../src/${path}';\nexport { ${names} };\n`;

const specOpeningLab = (body: string) =>
  `import { test } from './fixtures.js';\ntest('probe', async ({ lab }) => {\n${body}\n});\n`;

const specWithPage = (body: string) =>
  `import { expect, test } from './fixtures.js';\ntest('probe', async ({ page }) => {\n${body}\n});\n`;

const restrictedCount = async (body: string, filePath = 'e2e/probe.spec.ts') =>
  (await ruleIds(specWithPage(body), filePath)).filter((id) => id === 'no-restricted-syntax')
    .length;

// Loading the ESLint config and TypeScript parser is slow on a busy machine.
describe('library source lint rules', { timeout: 30_000 }, () => {
  it('UIC-HOOKS-3.1 rejects stylesheet imports', async () => {
    expect(await ruleIds("import './probe.css';\nexport {};\n")).toContain('ui/no-css-import');
    expect(await ruleIds("export * from './theme.scss';\n")).toContain('ui/no-css-import');
  });

  it('UIC-HOOKS-3.2 rejects static visual inline styles', async () => {
    const code = `export function Probe() {\n  return <div style={{ color: 'red', padding: 4 }} />;\n}\n`;
    const ids = await ruleIds(code);
    expect(ids.filter((id) => id === 'ui/no-static-inline-style')).toHaveLength(2);
  });

  it('UIC-HOOKS-3.2 rejects visual styles set imperatively', async () => {
    const code = `export function paint(node: HTMLElement) {\n  node.style.background = 'red';\n  node.style.setProperty('margin', '0');\n}\n`;
    const ids = await ruleIds(code, 'src/components/probe/paint.ts');
    expect(ids.filter((id) => id === 'ui/no-static-inline-style')).toHaveLength(2);
  });

  it('UIC-HOOKS-3.2 allows functional inline styles and documented custom properties', async () => {
    const code = `export function Probe({ top, width }: { top: number; width: number }) {\n  return <div className="ui-probe" style={{ position: 'absolute', top, width, '--ui-probe-width': \`\${width}px\` } as React.CSSProperties} />;\n}\n`;
    expect(await ruleIds(code)).not.toContain('ui/no-static-inline-style');
  });

  it('UIC-HOOKS-3.2 rejects class names that are not hooks', async () => {
    const code = `export function Probe() {\n  return <div className="flex gap-2" />;\n}\n`;
    expect(await ruleIds(code)).toContain('ui/hook-class-names');
  });

  it('UIC-HOOKS-3.1 UIC-PROVIDER-6.1 rejects styling packages and direct browser storage', async () => {
    const ids = await ruleIds(
      "import styled from 'styled-components';\nexport const value = localStorage.getItem('k');\nexport { styled };\n",
    );
    expect(ids).toContain('no-restricted-imports');
    expect(ids).toContain('no-restricted-globals');
  });

  it('rejects <Context.Provider> in source, tests and labs (I5)', async () => {
    const code = `import { createContext } from 'react';\nconst Probe = createContext(0);\nexport function Host() {\n  return <Probe.Provider value={1} />;\n}\nexport const Raw = Probe.Provider;\n`;
    for (const path of [
      'src/components/probe/probe.tsx',
      'src/components/probe/probe.test.tsx',
      'labs/src/probe.lab.tsx',
    ]) {
      const ids = await ruleIds(code, path);
      expect(
        ids.filter((id) => id === 'no-restricted-syntax'),
        path,
      ).toHaveLength(2);
    }
    const allowed = code
      .replace('<Probe.Provider value={1} />', '<Probe value={1} />')
      .replace('export const Raw = Probe.Provider;\n', '');
    expect(await ruleIds(allowed)).not.toContain('no-restricted-syntax');
  });

  it('does not apply library markup rules to tests', async () => {
    const code = `export function Probe() {\n  return <div className="caller" style={{ color: 'red' }} />;\n}\n`;
    const ids = await ruleIds(code, 'src/components/probe/probe.test.tsx');
    expect(ids).not.toContain('ui/hook-class-names');
    expect(ids).not.toContain('ui/no-static-inline-style');
  });

  it('UIC-SERVER-COMPONENTS-1.4 lets a module import a server-safe helper of a client component directly', async () => {
    const file = 'src/components/probe/probe-model.ts';
    // filter-bar.tsx is a client module; filter-matching.ts is server-safe.
    expect(await ruleIds(importProbe('filter-bar/filter-matching.js'), file)).not.toContain(
      'ui/component-imports',
    );
    // filter-editor.tsx is a client helper, which goes through the main module.
    expect(await ruleIds(importProbe('filter-bar/filter-editor.js'), file)).toContain(
      'ui/component-imports',
    );
  });

  it('UIC-PRIMITIVES-1.4 makes labs import a component through its entry point or main module', async () => {
    const lab = 'labs/src/probe.lab.tsx';
    expect(await ruleIds(importLabProbe('table/table-rows.js'), lab)).toContain(
      'ui/component-imports',
    );
    expect(await ruleIds(importLabProbe('table/index.js'), lab)).not.toContain(
      'ui/component-imports',
    );
    expect(await ruleIds(importLabProbe('table/table.js'), lab)).not.toContain(
      'ui/component-imports',
    );
  });

  it('UIC-PRIMITIVES-1.4 makes labs import shared utils and core only as their index re-exports them', async () => {
    const lab = 'labs/src/probe.lab.tsx';
    const internal = importLabNames('requireDefined', 'utils/require-defined.js');
    expect(await ruleIds(internal, lab)).toContain('ui/component-imports');
    const unlisted = importLabNames('formatStableTime', 'utils/relative-time.js');
    expect(await ruleIds(unlisted, lab)).toContain('ui/component-imports');
    // drawn-glyphs.ts passes on the glyphs of file-glyphs.tsx, not its path data.
    const notPassedOn = importLabNames('documentPdfPath', 'core/file-glyphs.js');
    expect(await ruleIds(notPassedOn, lab)).toContain('ui/component-imports');
    const namespace = "import * as glyphs from '../../src/core/glyphs.js';\nexport { glyphs };\n";
    expect(await ruleIds(namespace, lab)).toContain('ui/component-imports');
    for (const allowed of [
      importLabNames('formatCount', 'utils/count.js'),
      importLabNames('formatCount', 'utils/index.js'),
      importLabNames('UiProvider', 'core/provider.js'),
      // The index re-exports drawn-glyphs.ts whole, which re-exports this name from file-glyphs.ts.
      importLabNames('FilePdfGlyph', 'core/file-glyphs.js'),
      "import * as languages from '../../src/core/locales/index.js';\nexport { languages };\n",
    ]) {
      expect(await ruleIds(allowed, lab), allowed).not.toContain('ui/component-imports');
    }
    expect(await ruleIds(internal, 'e2e/probe.spec.ts')).not.toContain('ui/component-imports');
  });

  it('UIC-LABS-3.4 keeps component specs from scanning a lab they have only opened', async () => {
    const untouched =
      "  await lab.open('probe');\n  await lab.expectAccessible();\n  await page.keyboard.press('Tab');";
    const dark = "  await lab.open('probe', { theme: 'dark' });\n  await lab.expectAccessible();";
    const readFirst =
      "  await lab.open('probe');\n  await expect(page.getByRole('main')).toBeVisible();\n  await lab.expectAccessible();";
    // A file on labTest opens the lab out of sight.
    const openedBefore =
      "  await expect(page.getByRole('main')).toBeVisible();\n  await lab.expectAccessible();";
    for (const body of [untouched, dark, readFirst, openedBefore]) {
      expect(await ruleIds(specOpeningLab(body), 'e2e/probe.spec.ts'), body).toContain(
        'ui/no-untouched-lab-scan',
      );
    }
    const pressed =
      "  await lab.open('probe');\n  await page.keyboard.press('Tab');\n  await lab.expectAccessible();";
    const throughHelper =
      "  const press = () => page.keyboard.press('Tab');\n  await press();\n  await lab.expectAccessible();";
    for (const body of [pressed, throughHelper]) {
      expect(await ruleIds(specOpeningLab(body), 'e2e/probe.spec.ts'), body).not.toContain(
        'ui/no-untouched-lab-scan',
      );
    }
    const scoped =
      "  await lab.open('probe', { theme: 'dark' });\n  await lab.expectAccessible('.ui-probe');";
    expect(await ruleIds(specOpeningLab(scoped), 'e2e/probe.spec.ts')).not.toContain(
      'ui/no-untouched-lab-scan',
    );
    expect(await ruleIds(specOpeningLab(dark), 'e2e/accessibility.spec.ts')).not.toContain(
      'ui/no-untouched-lab-scan',
    );
  });

  it('UIC-LABS-3.2 UIC-LABS-3.7 keeps lab addresses and control heights in the e2e fixture', async () => {
    expect(await restrictedCount(`  page.locator('[data-lab-cell="size=md"]');`)).toBe(1);
    expect(
      await restrictedCount('  page.locator(`[data-lab-family="${String(1)}"] .ui-probe`);'),
    ).toBe(1);
    expect(
      await restrictedCount(
        "  await expect(page.locator('.ui-probe')).toHaveCSS('height', '28px');",
      ),
    ).toBe(1);
    expect(
      await restrictedCount(
        "  await expect(page.locator('.ui-probe')).toHaveCSS('height', '28px');",
        'e2e/control-sizes.spec.ts',
      ),
    ).toBe(0);
    expect(await restrictedCount("  page.locator('[data-lab-cell]');")).toBe(0);
  });

  it('does not apply library rules outside src', async () => {
    expect(
      await ruleIds("import './chrome.css';\nexport {};\n", 'labs/src/probe.ts'),
    ).not.toContain('ui/no-css-import');
  });

  it('re-enables every block-level fireEvent allowance it opens (T9)', () => {
    const files = ['src', 'test', 'e2e', 'labs/src']
      .flatMap((dir) =>
        readdirSync(dir, { recursive: true }).map((name) => join(dir, String(name))),
      )
      .filter((path) => /\.tsx?$/.test(path));
    const open = files.filter((path) => {
      const text = readFileSync(path, 'utf8');
      // A disable carries its reason after `--`; the enable that closes it needs none.
      const count = (word: string) =>
        text.match(
          new RegExp(
            String.raw`/\* eslint-${word} testing-library/prefer-user-event(?: -- [^*]*)? \*/`,
            'g',
          ),
        )?.length ?? 0;
      return count('disable') !== count('enable');
    });
    expect(open).toEqual([]);
  });
});
