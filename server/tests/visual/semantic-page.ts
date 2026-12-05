import assert from 'node:assert/strict';
import type { Page } from 'playwright';

export type WorkspacePageNameT = 'Classes' | 'Tests' | 'Semantics';

interface DocumentViewportT {
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
}

function selectedWorkspacePageHasLoaded(pageName: WorkspacePageNameT): boolean {
  const selectedTab: Element | null = document.querySelector('[role="tab"][aria-selected="true"]');
  const selectedName: string = selectedTab?.textContent?.trim() ?? '';
  const pageContent: Element | null = pageName === 'Semantics'
    ? document.querySelector('.semantics-page')
    : document.querySelector('.workspace');
  const loadingMessage: Element | null = document.querySelector('.mode-message[role="status"]');
  return selectedName === pageName && pageContent !== null && loadingMessage === null;
}

function documentViewport(): DocumentViewportT {
  const documentElement: HTMLElement = document.documentElement;
  return {
    scrollWidth: documentElement.scrollWidth,
    clientWidth: documentElement.clientWidth,
    scrollHeight: documentElement.scrollHeight,
    clientHeight: documentElement.clientHeight,
  };
}

export async function assertLoadedPageHasNoScrollbars(page: Page, pageName: WorkspacePageNameT): Promise<void> {
  await page.waitForFunction(selectedWorkspacePageHasLoaded, pageName);
  const viewport: DocumentViewportT = await page.evaluate(documentViewport);
  assert.ok(
    viewport.scrollWidth <= viewport.clientWidth,
    `${pageName} page has a horizontal scrollbar: scrollWidth=${viewport.scrollWidth}, clientWidth=${viewport.clientWidth}`,
  );
  assert.ok(
    viewport.scrollHeight <= viewport.clientHeight,
    `${pageName} page has a vertical scrollbar: scrollHeight=${viewport.scrollHeight}, clientHeight=${viewport.clientHeight}`,
  );
}
