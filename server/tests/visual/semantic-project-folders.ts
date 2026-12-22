import type { Locator } from 'playwright';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockWorkspace, type RunningMockBridge } from './support/mock-bridge.js';
import { page } from './test-support.js';

export interface ProjectFolder {
  readonly name: string;
  readonly uri: string;
  readonly index: number;
}

export const SAMPLE_PROJECT_FOLDER: ProjectFolder = {
  name: 'codAIgram',
  uri: 'file:///c%3A/Users/yariv/Source/Effective/codAIgram/codAIgram',
  index: 0,
};

export const PATH_DISPLAY_PROJECT_FOLDERS: readonly ProjectFolder[] = [
  SAMPLE_PROJECT_FOLDER,
  {
    name: 'Second Project',
    uri: 'file:///c%3A/Users/yariv/Source/Effective/second-project/second-project',
    index: 1,
  },
];

export const MANY_PROJECT_FOLDERS: readonly ProjectFolder[] = Array.from({ length: 15 }, createProjectFolder);

function createProjectFolder(_unused: undefined, index: number): ProjectFolder {
  const name: string = `Workspace ${String(index + 1).padStart(2, '0')}`;
  const encodedName: string = encodeURIComponent(name);
  return {
    name,
    uri: `file:///c%3A/Users/yariv/Source/Effective/${encodedName}/${encodedName}`,
    index,
  };
}

interface ProjectFolderTestHook {
  readonly connectToVscodeBridge: (connectionLink: string) => Promise<void>;
  readonly getVscodeWorkspaces: () => readonly ProjectFolder[];
}

type WindowWithProjectFolderHookT = Window & { readonly __app: ProjectFolderTestHook };
interface ProjectFolderScrollOptions {
  readonly direction: 'up' | 'down';
  readonly amount: number;
}
export interface ConnectedWorkspacePopup {
  readonly mock: RunningMockBridge;
  readonly dialog: Locator;
}

export async function openProjectFoldersPopup(): Promise<Locator> {
  const selector: Locator = page.getByRole('combobox', { name: 'Current project' });
  await selector.waitFor({ state: 'visible' });
  await selector.hover();
  await page.getByRole('button', { name: 'Project settings' }).click();
  return page.getByRole('dialog', { name: 'VS Code workspaces' });
}

export async function connectToMockBridge(connectionLink: string): Promise<void> {
  await page.evaluate(connectToMockBridgeInBrowser, connectionLink);
}

async function connectToMockBridgeInBrowser(link: string): Promise<void> {
  const hook: ProjectFolderTestHook = (window as unknown as WindowWithProjectFolderHookT).__app;
  await hook.connectToVscodeBridge(link);
}

export async function getProjectFolders(): Promise<readonly ProjectFolder[]> {
  return page.evaluate(getProjectFoldersInBrowser);
}

function getProjectFoldersInBrowser(): readonly ProjectFolder[] {
  const hook: ProjectFolderTestHook = (window as unknown as WindowWithProjectFolderHookT).__app;
  return hook.getVscodeWorkspaces();
}

export async function scrollProjectFolderScrollbar(direction: 'up' | 'down', amount: number): Promise<number> {
  const list: Locator = page.locator('.vscode-workspace-list');
  const options: ProjectFolderScrollOptions = { direction, amount };
  return list.evaluate(scrollProjectFolderListInBrowser, options);
}

function scrollProjectFolderListInBrowser(element: HTMLElement, scrollOptions: ProjectFolderScrollOptions): number {
  const delta: number = scrollOptions.direction === 'down' ? scrollOptions.amount : -scrollOptions.amount;
  element.scrollTop += delta;
  return element.scrollTop;
}

export async function connectAndOpenProjectFolders(folders: readonly MockWorkspace[], scannedFolderPaths?: readonly string[]): Promise<ConnectedWorkspacePopup> {
  const mock: RunningMockBridge = await startMockBridgeWithFolders(folders, 0, [], [], [], scannedFolderPaths);
  try {
    const firstFolder: MockWorkspace | undefined = folders.at(0);
    if (!firstFolder) {
      // UNTRUST-ALLOW-UNLOGGED-THROW: This is a test fixture programming error detected before starting the browser connection; the fixed message identifies the empty input and contains no sensitive runtime data.
      throw new Error('At least one mock workspace folder is required.');
    }
    await page.reload();
    const dialog: Locator = await openProjectFoldersPopup();
    await connectToMockBridge(mock.connectionUrl);
    await dialog.locator('.vscode-workspace-list').waitFor({ state: 'visible' });
    await dialog.getByText(firstFolder.name, { exact: true }).waitFor({ state: 'visible' });
    return { mock, dialog };
  } catch (error: unknown) {
    console.error('Could not prepare the mock VS Code workspace popup for a visual test.', error);
    await stopMockBridge(mock.process);
    await removeMockBridgeConfig(mock.configPath);
    // UNTRUST-ALLOW-UNLOGGED-THROW: The caught setup failure was logged above; rethrow it unchanged after releasing the mock process and its temporary configuration.
    throw error;
  }
}

export async function connectSingleProjectFolder(folder: MockWorkspace): Promise<{ readonly mock: RunningMockBridge; readonly uri: string }> {
  const mock: RunningMockBridge = await startMockBridgeWithFolders([folder]);
  try {
    await page.evaluate(() => {
      window.localStorage.removeItem('codaigram.vscodeBridgeWorkspaceUris');
      window.localStorage.removeItem('codaigram.vscodeBridgeSession');
    });
    await page.reload();
    await page.getByRole('combobox', { name: 'Current project' }).hover();
    await page.getByRole('button', { name: 'Project settings' }).click();
    const dialog: Locator = page.getByRole('dialog', { name: 'VS Code workspaces' });
    await dialog.getByRole('textbox', { name: 'VS Code bridge link' }).fill(mock.connectionUrl);
    await dialog.getByRole('button', { name: 'Connect' }).click();
    await dialog.locator('.vscode-workspace-list').waitFor({ state: 'visible' });
    await page.waitForFunction((uri: string) => window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') === JSON.stringify([uri]), folder.uri);
    return { mock, uri: folder.uri };
  } catch (error: unknown) {
    console.error('Could not verify automatic selection for a single mock workspace folder.', error);
    await stopMockBridge(mock.process);
    await removeMockBridgeConfig(mock.configPath);
    // UNTRUST-ALLOW-UNLOGGED-THROW: The caught setup failure was logged above; rethrow it unchanged after releasing the mock process and its temporary configuration.
    throw error;
  }
}

export async function closeProjectFoldersPopup(mock: RunningMockBridge): Promise<void> {
  await page.reload();
  await stopMockBridge(mock.process);
  await removeMockBridgeConfig(mock.configPath);
}
