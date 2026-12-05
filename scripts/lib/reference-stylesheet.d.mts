// Types of reference-stylesheet.mjs, for the TypeScript tests.

export declare const REFERENCE_STYLESHEET: string;
export declare const BROWSER_FLOOR: {
  chrome: number;
  edge: number;
  firefox: number;
  safari: number;
  ios_saf: number;
};
export declare const BROWSER_TARGETS: string[];
export declare const REFERENCE_LAYER: string;
export declare const SHADCN_TOKENS_LAYER: string;
export declare const SHADCN_LAYER: string;
export declare function referenceStylesheetProblems(css: string): string[];
export declare const SHADCN_STYLESHEET: string;
export declare function shadcnStylesheetProblems(css: string): string[];
