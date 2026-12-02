import type { Locator } from 'playwright';
import { page } from './test-support.js';
import { logAndThrow } from './logging.js';

type BridgeConnectionOutcomeT = 'connected' | 'auto-finished' | 'failed';
interface BridgeWorkspaceForTest {
  readonly name: string;
  readonly uri: string;
  readonly subfolders?: readonly BridgeWorkspaceForTest[];
}

interface WorkspaceSelectionState {
  workspaceUris: readonly string[];
  aiSupportingUris: readonly string[];
}

interface WorkspaceLocation {
  readonly name: string;
  readonly uri: string;
}

interface CodaigramAppTestHooks {
  getVscodeWorkspaces?: () => readonly BridgeWorkspaceForTest[];
  connectToVscodeBridge?: (url: string) => Promise<void>;
  isVscodeBridgeConnected?: () => boolean;
  setVscodeWorkspaceSelection?: (workspaceUris: readonly string[], aiSupportingUris: readonly string[]) => void;
}

interface TestWindow extends Window {
  __app?: CodaigramAppTestHooks;
}

interface ChatWorkspaceSelection {
  readonly aiSupportingFolderNames: readonly string[];
  readonly workFolderNames: readonly string[];
}

export async function openChatPanel(): Promise<Locator> {
  await page.getByRole('button', { name: 'Toggle chat panel' }).click();
  const chat: Locator = page.getByRole('complementary', { name: 'Chat panel' });
  await chat.waitFor({ state: 'visible' });
  return chat;
}

export async function connectToBridgeFromSettings(connectionUrl: string, selection?: ChatWorkspaceSelection): Promise<readonly string[]> {
  const projectSelector: Locator = page.getByRole('combobox', { name: 'Current project' });
  await projectSelector.hover();
  await page.getByRole('button', { name: 'Project settings' }).click();
  const settings: Locator = page.getByRole('dialog', { name: 'VS Code workspaces' });
  await settings.getByRole('textbox', { name: 'VS Code bridge link' }).fill(connectionUrl);
  await settings.getByRole('button', { name: 'Connect' }).click();
  const workspaceList: Locator = settings.locator('.vscode-workspace-list');
  const connectionError: Locator = settings.getByRole('alert');
  const connectionOutcome: BridgeConnectionOutcomeT = await Promise.race([
    workspaceList.waitFor({ state: 'visible' }).then(() => 'connected' as const),
    settings.waitFor({ state: 'hidden' }).then(() => 'auto-finished' as const),
    connectionError.waitFor({ state: 'visible' }).then(() => 'failed' as const),
  ]);
  if (connectionOutcome === 'failed') {
    const errorText: string = (await connectionError.innerText()).trim();
    logAndThrow(new Error(`Could not connect to the VS Code bridge: ${errorText}`));
  }
  const workspaceNames: string[] = connectionOutcome === 'connected'
    ? await settings.locator('.vscode-workspace-list li strong').allTextContents()
    : await page.evaluate(flattenWorkspaceNamesInBrowser);
  if (selection && connectionOutcome === 'connected') {
    for (let index: number = 0; index < selection.aiSupportingFolderNames.length; index++) {
      const folderName: string = selection.aiSupportingFolderNames[index] as string;
      await settings.getByRole('button', { 
        name: `Cycle selection for ${folderName}` 
      }).click();
    }
    for (let index: number = 0; index < selection.workFolderNames.length; index++) {
      const folderName: string = selection.workFolderNames[index] as string;
      await settings.getByRole('checkbox', { name: folderName }).check();
    }
  }
  if (connectionOutcome === 'connected') {
    await settings.getByRole('button', { name: 'Close VS Code bridge settings' }).click();
    await settings.waitFor({ state: 'hidden' });
  }
  return workspaceNames;
}

export async function connectToBridgeViaTestHook(connectionUrl: string, selection?: ChatWorkspaceSelection): Promise<readonly string[]> {
  await page.waitForFunction(() => typeof (window as TestWindow).__app?.connectToVscodeBridge === 'function');
  const connectionSucceeded: boolean = await page.evaluate(connectToVscodeBridgeInBrowser, connectionUrl);
  if (!connectionSucceeded) logAndThrow(new Error('The test bridge connection hook is unavailable.'));
  await page.waitForFunction(() => (window as TestWindow).__app?.isVscodeBridgeConnected?.() === true);
  const workspaces: readonly WorkspaceLocation[] = await page.evaluate(flattenWorkspacesInBrowser);
  if (selection) {
    const workspaceUris: string[] = selection.workFolderNames.map((folderName: string): string => findWorkspaceUri(workspaces, folderName));
    const aiSupportingUris: string[] = selection.aiSupportingFolderNames.map((folderName: string): string => findWorkspaceUri(workspaces, folderName));
    const selectionState: WorkspaceSelectionState = { workspaceUris, aiSupportingUris };
    const selectionSucceeded: boolean = await page.evaluate(setWorkspaceSelectionInBrowser, selectionState);
    if (!selectionSucceeded) logAndThrow(new Error('The test workspace-selection hook is unavailable.'));
  }
  return workspaces.map((workspace: WorkspaceLocation): string => workspace.name);
}

function findWorkspaceUri(workspaces: readonly WorkspaceLocation[], folderName: string): string {
  const folder: WorkspaceLocation | undefined = workspaces.find((item: WorkspaceLocation): boolean => item.name === folderName);
  if (!folder) return logAndThrow(new Error(`Workspace folder ${folderName} was not returned by the VS Code bridge.`));
  return folder.uri;
}

function flattenWorkspaceNamesInBrowser(): string[] {
  function flatten(items: readonly BridgeWorkspaceForTest[]): string[] {
    return items.flatMap((item: BridgeWorkspaceForTest): readonly string[] => [
      item.name,
      ...flatten(item.subfolders ?? []),
    ]);
  }
  const folders: readonly BridgeWorkspaceForTest[] = (window as TestWindow).__app?.getVscodeWorkspaces?.() ?? [];
  return flatten(folders);
}

async function connectToVscodeBridgeInBrowser(url: string): Promise<boolean> {
  const connect: ((connectionUrl: string) => Promise<void>) | undefined = (window as TestWindow).__app?.connectToVscodeBridge;
  if (!connect) return false;
  await connect(url);
  return true;
}

function flattenWorkspacesInBrowser(): WorkspaceLocation[] {
  const folders: readonly BridgeWorkspaceForTest[] = (window as TestWindow).__app?.getVscodeWorkspaces?.() ?? [];
  const flattened: WorkspaceLocation[] = [];
  function collect(items: readonly BridgeWorkspaceForTest[]): void {
    items.forEach((item: BridgeWorkspaceForTest): void => {
      flattened.push({ name: item.name, uri: item.uri });
      collect(item.subfolders ?? []);
    });
  }
  collect(folders);
  return flattened;
}

function setWorkspaceSelectionInBrowser(selectionState: WorkspaceSelectionState): boolean {
  const setSelection: ((workspaceUris: readonly string[], aiSupportingUris: readonly string[]) => void) | undefined = (window as TestWindow).__app?.setVscodeWorkspaceSelection;
  if (!setSelection) return false;
  setSelection(selectionState.workspaceUris, selectionState.aiSupportingUris);
  return true;
}
