import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator } from 'playwright';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'opens the Semantics page from the top bar',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/23 09:35', text: 'Add a Semantics page to the top bar alongside Classes and Tests. Add a visual test that clicks Semantics and verifies the page is displayed.' },
    ],
  },
};

export function registerSemanticsPageCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const semanticsTab: Locator = page.getByRole('tab', { name: 'Semantics' });
    await semanticsTab.waitFor({ state: 'visible' });
    await semanticsTab.click();
    await assertLoadedPageHasNoScrollbars(page, 'Semantics');

    const semanticsTabIsSelected: string | null = await semanticsTab.getAttribute('aria-selected');
    assert.equal(semanticsTabIsSelected, 'true');
    const semanticsPageHeadingIsVisible: boolean = await page.getByRole('heading', { name: 'Semantics', level: 1 }).isVisible();
    assert.equal(semanticsPageHeadingIsVisible, true);
    const semanticsWorkspaceCount: number = await page.locator('.semantics-workspace').count();
    assert.equal(semanticsWorkspaceCount, 1);
    const editorCountOnSemanticsPage: number = await page.locator('.editor').count();
    assert.equal(editorCountOnSemanticsPage, 0);
    const testsTreeCountOnSemanticsPage: number = await page.locator('.tests-tree').count();
    assert.equal(testsTreeCountOnSemanticsPage, 0);
  });
}
