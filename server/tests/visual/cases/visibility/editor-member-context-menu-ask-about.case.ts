import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import { page, setVisualClassesFromJson } from '../../test-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'offers Ask about from a text editor member context menu',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/25 00:00', text: 'Add a visual test that right-clicking a class member in the text editor opens a context menu containing the Ask about... option.' },
    ],
  },
};

export function registerEditorMemberContextMenuAskAboutCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClassesFromJson([{
      name: 'EditorContextMenuClass',
      component: '',
      methods: [{ name: 'execute', overloads: [{ args: [] }] }],
      relations: [],
    }]);
    await page.reload();
    await page.waitForFunction(() => Boolean((window as Window & { __app?: { selectClass?: (name: string) => void } }).__app?.selectClass));
    await page.evaluate(() => (window as Window & { __app?: { selectClass?: (name: string) => void } }).__app?.selectClass?.('EditorContextMenuClass'));
    await page.locator('.cm-content').waitFor();
    const editorText: string = await page.locator('.cm-content').innerText();
    const editorContainsExecuteMethod: boolean = editorText.includes('execute()');
    const missingMethodDiagnostic: string = `Editor did not load the expected method. Text: ${editorText}`;
    assert.ok(editorContainsExecuteMethod, missingMethodDiagnostic);
    const methodLine: Locator = page.locator('.cm-line').filter({ hasText: 'execute()' });
    await methodLine.waitFor();
    await methodLine.click({ button: 'right' });

    const menu: Locator = page.getByRole('menu', { name: 'Text member actions' });
    await menu.waitFor();
    const askAbout: Locator = menu.getByRole('menuitem', { name: 'Ask about...' });
    await askAbout.waitFor();
    const askAboutMenuItemText: string = await askAbout.innerText();
    assert.equal(askAboutMenuItemText, 'Ask about...');
  });
}
