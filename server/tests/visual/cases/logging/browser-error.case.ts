import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { page } from "../../test-support.js";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "records browser logAndThrow failures in the visual test log",
  testType: 'playwright',
  prompt: { availability: "available", history: [] },
};

export function registerBrowserErrorLoggingCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const visualLoggingProbeRequest: Promise<unknown> = page.evaluate(() => window.logAndThrow(new Error("visual logging probe")));
    const visualLoggingProbeErrorPattern: RegExp = /visual logging probe/;
    await assert.rejects(
       visualLoggingProbeRequest,
       visualLoggingProbeErrorPattern,
    );
    const logContents: string = readFileSync("logs/visual-tests.log", "utf8");
    const visualLoggingWarningPattern: RegExp = /WARNING Error: visual logging probe/;
    assert.match(logContents, visualLoggingWarningPattern);
  });
}
