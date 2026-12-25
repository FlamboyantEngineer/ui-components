// A server a test runs as a child process: what it prints, and its end.

import type { ChildProcess } from 'node:child_process';

/** The address a lab server prints once it listens. */
export const SERVER_URL = /http:\/\/127\.0\.0\.1:\d+\//;

/** The first line of `child`'s output that matches `pattern`. */
export function readUntil(child: ChildProcess, pattern: RegExp): Promise<string> {
  return new Promise((resolve, reject) => {
    child.stdout?.on('data', (chunk: Buffer) => {
      const match = pattern.exec(chunk.toString());
      if (match) resolve(match[0]);
    });
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`Lab server exited with ${code}`)));
  });
}

/** Ends `child`, unless it ended by itself. */
export async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const stopped = new Promise<void>((resolve) => {
    child.once('exit', () => resolve());
  });
  child.kill();
  await stopped;
}
