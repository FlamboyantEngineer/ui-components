// The math typesetter a provider supplies (UIC-PROVIDER-9.1). The types live in core so the
// provider can carry one without importing a component or KaTeX.

export interface MathRenderOptions {
  displayMode: boolean;
}

/** A renderer's answer: MathML markup, or why the source does not typeset. */
export type MathRender = { ok: true; mathml: string } | { ok: false; message: string };

/** Typesets LaTeX source to MathML. The library renders the markup through its allow-list. */
export type MathRenderer = (
  source: string,
  options: MathRenderOptions,
) => MathRender | Promise<MathRender>;
