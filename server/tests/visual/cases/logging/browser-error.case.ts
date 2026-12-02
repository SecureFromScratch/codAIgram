import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { page } from "../../test-support.js";

export const TEST_CASE_METADATA: {
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  title: string;
  prompt: {
    availability: string;
    [archivedField: string]: unknown;
    history: { when: string; text: string; }[];
  };
} = {
  title: "records browser logAndThrow failures in the visual test log",
  testType: 'playwright',
  prompt: {
    availability: "available",
    old: "Make browser-side visual test errors use the client logAndThrow and capture browser console output in a file for later inspection.",
  
    history: [],
  },
};

export function registerBrowserErrorLoggingCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await assert.rejects(
      page.evaluate(() => window.logAndThrow(new Error("visual logging probe"))),
      /visual logging probe/,
    );
    const logContents: string = readFileSync("logs/visual-tests.log", "utf8");
    assert.match(logContents, /WARNING Error: visual logging probe/);
  });
}
