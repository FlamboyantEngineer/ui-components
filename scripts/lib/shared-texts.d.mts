// Types of shared-texts.mjs, for the TypeScript tests.

export declare const sharedTexts: Readonly<Record<string, string>>;
export declare function expandSharedTexts(messages: Record<string, string>): Record<string, string>;
export declare function readLanguageFile(path: string): Record<string, string>;
