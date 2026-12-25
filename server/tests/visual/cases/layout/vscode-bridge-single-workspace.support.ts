import type { Locator } from 'playwright';
import { FileName } from '@codaigram/shared/file-and-path';
import { page } from '../../test-support.js';
import { setVisualClasses, VISUAL_CLASSES } from '../../test-support.js';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import { logAndThrow } from '../../logging.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type RunningMockBridge } from '../../support/mock-bridge.js';
import type { ConnectedWorkspacePopup } from '../../semantic-project-folders.js';
import type { MockWorkspace } from '../../support/mock-bridge.js';
import { onlyForTests } from '@codaigram/shared/class-types';


export const SINGLE_WORKSPACE: MockWorkspace = {
  name: 'only-project',
  uri: 'file:///workspace/only-project',
  index: 0,
} as const;

function createClassDetailsForWorkspace(classDetails: ClassDetailsT, workspaceName: string): ClassDetailsT {
  return {
    name: classDetails.name,
    component: new FileName(workspaceName),
    sourceFile: classDetails.sourceFile,
    methods: classDetails.methods,
    relations: classDetails.relations,
    ...(classDetails.usage ? { usage: classDetails.usage } : {}),
    ...(classDetails.modifiedAt ? { modifiedAt: classDetails.modifiedAt } : {}),
    ...(classDetails.state ? { state: classDetails.state } : {}),
    ...(classDetails.aliasType !== undefined ? { aliasType: classDetails.aliasType } : {}),
  };
}

export async function openSingleWorkspaceBridgeSettings(): Promise<ConnectedWorkspacePopup> {
  const classesWithScannedWorkspace: ClassDetailsT[] = [...onlyForTests.vv_ClassDetailsList.parse([])];
  for (const classDetails of VISUAL_CLASSES) {
    classesWithScannedWorkspace.push(createClassDetailsForWorkspace(classDetails, SINGLE_WORKSPACE.name));
  }
  await setVisualClasses(classesWithScannedWorkspace);
  await page.evaluate(() => {
    window.localStorage.removeItem('codaigram.vscodeBridgeWorkspaceUris');
    window.localStorage.removeItem('codaigram.vscodeBridgeSession');
  });
  await page.reload();
  const mock: RunningMockBridge = await startMockBridgeWithFolders([SINGLE_WORKSPACE]);
  try {
    await page.getByRole('combobox', { name: 'Current project' }).hover();
    await page.getByRole('button', { name: 'Project settings' }).click();
    const dialog: Locator = page.getByRole('dialog', { name: 'VS Code workspaces' });
    await dialog.getByRole('textbox', { name: 'VS Code bridge link' }).fill(mock.connectionUrl);
    await dialog.getByRole('button', { name: 'Connect' }).click();
    return { mock, dialog };
  } catch (error: unknown) {
    console.error(error);
    await stopMockBridge(mock.process);
    removeMockBridgeConfig(mock.configPath);
    logAndThrow(error instanceof Error ? error : new Error(String(error)));
  }
}

export async function closeSingleWorkspaceBridge(mock: RunningMockBridge): Promise<void> {
  await page.evaluate(() => {
    window.localStorage.removeItem('codaigram.vscodeBridgeWorkspaceUris');
    window.localStorage.removeItem('codaigram.vscodeBridgeSession');
  });
  await page.reload();
  await stopMockBridge(mock.process);
  removeMockBridgeConfig(mock.configPath);
}
