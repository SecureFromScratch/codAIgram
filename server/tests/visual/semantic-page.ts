import assert from 'node:assert/strict';
import type { Page } from 'playwright';

export type WorkspacePageNameT = 'Classes' | 'Tests' | 'Semantics';

interface DocumentViewport {
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
}

function selectedWorkspacePageHasLoaded(pageName: WorkspacePageNameT): boolean {
  // UNTRUST-ALLOW-NULLISH: The browser query returns null until a tab is rendered; this test polls that absence as part of its page readiness condition.
  const selectedTab: Element | null = document.querySelector('[role="tab"][aria-selected="true"]');
  const selectedName: string = selectedTab?.textContent?.trim() ?? '';
  // UNTRUST-ALLOW-NULLISH: The requested workspace view may not be mounted while navigation is in progress, so querySelector's null result is required for the readiness check.
  const pageContent: Element | null = pageName === 'Semantics'
    ? document.querySelector('.semantics-page')
    : document.querySelector('.workspace');
  // UNTRUST-ALLOW-NULLISH: A status message is absent after loading completes; querySelector returns null for that expected DOM state and the readiness predicate checks it.
  const loadingMessage: Element | null = document.querySelector('.mode-message[role="status"]');
  return selectedName === pageName && Boolean(pageContent) && !loadingMessage;
}

function documentViewport(): DocumentViewport {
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
  const viewport: DocumentViewport = await page.evaluate(documentViewport);
  const horizontalScrollbarMessage: string = `${pageName} page has a horizontal scrollbar: scrollWidth=${viewport.scrollWidth}, clientWidth=${viewport.clientWidth}`;
  assert.ok(
    viewport.scrollWidth <= viewport.clientWidth,
    horizontalScrollbarMessage,
  );
  const verticalScrollbarMessage: string = `${pageName} page has a vertical scrollbar: scrollHeight=${viewport.scrollHeight}, clientHeight=${viewport.clientHeight}`;
  assert.ok(
    viewport.scrollHeight <= viewport.clientHeight,
    verticalScrollbarMessage,
  );
}
