import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { htmlScopeCases } from '../../../test/html-scope-fixtures.js';
import { hydrateServerHtml } from '../../../test/hydrate.js';
import { HtmlMarkup } from './html-markup.js';

describe('HtmlMarkup filtered scope boundaries', () => {
  for (const sample of htmlScopeCases) {
    it(`UIC-HTML-MARKUP-1.2 UIC-HTML-MARKUP-1.3 UIC-HTML-MARKUP-1.7 UIC-HTML-MARKUP-2.1 hydrates ${sample.name} without replacing server nodes`, async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const content = <HtmlMarkup markup={sample.markup} policy={sample.policy} />;
      const serverNodes: Node[] = [];
      const { host, serverHtml, onRecoverableError } = await hydrateServerHtml(content, {
        onServer: (server) => {
          expect(server.innerHTML).toBe(renderToString(content));
          expect(server).toHaveTextContent(sample.text);
          const walker = document.createTreeWalker(server, NodeFilter.SHOW_ALL);
          while (walker.nextNode()) serverNodes.push(walker.currentNode);
        },
      });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(host.innerHTML).toBe(serverHtml);
      expect(serverNodes.every((node) => host.contains(node))).toBe(true);
      expect(consoleError).not.toHaveBeenCalled();
    });
  }
});
