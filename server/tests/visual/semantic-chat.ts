import type { Locator } from 'playwright';
import { page } from './test-support.js';
import { logAndThrow } from './logging.js';

type BridgeConnectionOutcomeT = 'connected' | 'auto-finished' | 'failed';
type BridgeWorkspaceForTestT = {
  readonly name: string;
  readonly uri: string;
  readonly subfolders?: readonly BridgeWorkspaceForTestT[];
};

export type ChatWorkspaceSelectionT = {
  readonly aiSupportingFolderNames: readonly string[];
  readonly workFolderNames: readonly string[];
};

export async function openChatPanel(): Promise<Locator> {
  await page.getByRole('button', { name: 'Toggle chat panel' }).click();
  const chat: Locator = page.getByRole('complementary', { name: 'Chat panel' });
  await chat.waitFor({ state: 'visible' });
  return chat;
}

export async function connectToBridgeFromSettings(connectionUrl: string, selection?: ChatWorkspaceSelectionT): Promise<readonly string[]> {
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
    : await page.evaluate(() => {
      const flatten = (items: readonly BridgeWorkspaceForTestT[]): string[] => items.flatMap((item: BridgeWorkspaceForTestT) => [item.name, ...flatten(item.subfolders ?? [])]);
      const folders: readonly BridgeWorkspaceForTestT[] = (window as Window & { __app?: { getVscodeWorkspaces?: () => readonly BridgeWorkspaceForTestT[] } }).__app?.getVscodeWorkspaces?.() ?? [];
      return flatten(folders);
    });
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

export async function connectToBridgeViaTestHook(connectionUrl: string, selection?: ChatWorkspaceSelectionT): Promise<readonly string[]> {
  await page.waitForFunction(() => typeof (window as Window & { __app?: { connectToVscodeBridge?: (url: string) => Promise<void> } }).__app?.connectToVscodeBridge === 'function');
  await page.evaluate(async (url: string) => {
    const connect: ((link: string) => Promise<void>) | undefined = (window as Window & { __app?: { connectToVscodeBridge?: (link: string) => Promise<void> } }).__app?.connectToVscodeBridge;
    if (!connect) throw new Error('The test bridge connection hook is unavailable.');
    await connect(url);
  }, connectionUrl);
  await page.waitForFunction(() => (window as Window & { __app?: { isVscodeBridgeConnected?: () => boolean } }).__app?.isVscodeBridgeConnected?.() === true);
  const workspaces: { name: string; uri: string }[] = await page.evaluate(() => {
    const folders: readonly BridgeWorkspaceForTestT[] = (window as Window & { __app?: { getVscodeWorkspaces?: () => readonly BridgeWorkspaceForTestT[] } }).__app?.getVscodeWorkspaces?.() ?? [];
    const flattened: { name: string; uri: string }[] = [];
    const collect: (items: readonly BridgeWorkspaceForTestT[]) => void = (items: readonly BridgeWorkspaceForTestT[]): void => {
      items.forEach((item) => {
        flattened.push({ name: item.name, uri: item.uri });
        collect(item.subfolders ?? []);
      });
    };
    collect(folders);
    return flattened;
  });
  if (selection) {
    const findUri: (folderName: string) => string = (folderName: string): string => {
      const folder: { name: string; uri: string } | undefined = workspaces.find((item: { name: string; uri: string }) => item.name === folderName);
      if (!folder) return logAndThrow(new Error(`Workspace folder ${folderName} was not returned by the VS Code bridge.`));
      return folder.uri;
    };
    const workspaceUris: string[] = selection.workFolderNames.map(findUri);
    const aiSupportingUris: string[] = selection.aiSupportingFolderNames.map(findUri);
    await page.evaluate((selectionState: { workspaceUris: string[]; aiSupportingUris: string[] }) => {
      const setSelection: ((workspaceUris: readonly string[], aiSupportingUris: readonly string[]) => void) | undefined = (window as Window & { __app?: { setVscodeWorkspaceSelection?: (workspaceUris: readonly string[], aiSupportingUris: readonly string[]) => void } }).__app?.setVscodeWorkspaceSelection;
      if (!setSelection) throw new Error('The test workspace-selection hook is unavailable.');
      setSelection(selectionState.workspaceUris, selectionState.aiSupportingUris);
    }, { workspaceUris, aiSupportingUris });
  }
  return workspaces.map((workspace: { name: string; uri: string }) => workspace.name);
}
