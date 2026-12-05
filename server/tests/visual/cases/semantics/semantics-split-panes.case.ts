import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator } from 'playwright';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';

interface PanePosition {
  x: number;
  y: number;
}
type PanePositionProbeT = (element: HTMLElement) => PanePosition;

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'splits the Semantics page into Glossary and References panes',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/23 09:35', text: 'Add a visual test that verifies the Semantics page has side-by-side Glossary and References panes.' },
    ],
  },
};

export function registerSemanticsSplitPanesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await page.getByRole('tab', { name: 'Semantics' }).click();
    await assertLoadedPageHasNoScrollbars(page, 'Semantics');

    const glossaryPane: Locator = page.locator('.semantics-glossary-pane');
    const referencesPane: Locator = page.locator('.semantics-references-pane');
    const glossaryHeadingIsVisible: boolean = await page.getByRole('heading', { name: 'Glossary', level: 2 }).isVisible();
    assert.equal(glossaryHeadingIsVisible, true);
    const referencesHeadingIsVisible: boolean = await page.getByRole('heading', { name: 'References', level: 2 }).isVisible();
    assert.equal(referencesHeadingIsVisible, true);
    const glossaryPaneCount: number = await glossaryPane.count();
    assert.equal(glossaryPaneCount, 1);
    const referencesPaneCount: number = await referencesPane.count();
    assert.equal(referencesPaneCount, 1);

    const measurePanePosition: PanePositionProbeT = (element): PanePosition => {
      const bounds: DOMRect = element.getBoundingClientRect();
      return { x: bounds.x, y: bounds.y };
    };
    const glossaryPosition: PanePosition = await glossaryPane.evaluate(measurePanePosition);
    const referencesPosition: PanePosition = await referencesPane.evaluate(measurePanePosition);
    const glossaryIsLeftOfReferences: boolean = glossaryPosition.x < referencesPosition.x;
    assert.ok(glossaryIsLeftOfReferences, 'Glossary should be to the left of References.');
    assert.equal(glossaryPosition.y, referencesPosition.y, 'Both panes should share the same top edge.');
  });
}
