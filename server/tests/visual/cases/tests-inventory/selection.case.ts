import type { Page } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
type PageGetByRoleMethodT = Page['getByRole'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'selects a test and identifies its flow in the diagram pane',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/28 00:00', text: 'In the Tests panel, clicking a test selects it and identifies that test in the flow diagram pane.' },
    ],
  },
};

export function registerTestFlowSelectionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await page.getByRole('tab', { name: 'Tests' }).click();
    await assertLoadedPageHasNoScrollbars(page, 'Tests');

    const selectedTest: ReturnType<PageGetByRoleMethodT> = page.getByRole('button', { name: /renders-class/u });
    await selectedTest.click();

    const selectedTestIsPressed: string | null = await selectedTest.getAttribute('aria-pressed');
    assert.equal(selectedTestIsPressed, 'true');
    const selectedTestHeadingCount: number = await page.getByRole('heading', { name: 'diagram.renders-class', level: 2 }).count();
    assert.equal(selectedTestHeadingCount, 1);
  });
}

