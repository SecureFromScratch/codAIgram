import * as assert from 'node:assert';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { createBridgeClient } from '@codaigram/bridge-protocol';
import type { BridgeClient, BridgeSocket } from '@codaigram/bridge-protocol';
import NodeWebSocket from 'ws';
import type { BridgeApi } from './extension.helpers';
import type { TestCaseMetadata } from '../testCaseMetadata';

interface WorkspaceProjectInfo {
  readonly name: string;
  readonly uri: string;
  readonly index: number;
  readonly configuredAgents: readonly string[];
  readonly subfolders?: readonly WorkspaceProjectInfo[];
};
interface WorkspaceProjectNode {
  readonly name: string;
  readonly subfolders: readonly WorkspaceProjectNode[];
};

const PROJECTS: readonly WorkspaceProjectNode[] = [
  { name: 'client', subfolders: [] },
  { name: 'server', subfolders: [] },
  { name: 'shared', subfolders: [] },
  { name: 'bridge-protocol', subfolders: [] },
  { name: 'tools', subfolders: [] },
];

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'returns every scanner-associated folder from the discovered VS Code workspace tree',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/07 00:00', text: 'Make the actual bridge return every scanned component folder and exclude discovered folders that were not scanned for the selected project.' }],
  },
};

function projectTree(folders: readonly WorkspaceProjectInfo[]): readonly WorkspaceProjectNode[] {
  return folders.map((folder: WorkspaceProjectInfo): WorkspaceProjectNode => ({
    name: folder.name,
    subfolders: projectTree(folder.subfolders ?? []),
  }));
}

export function registerWorkspaceProjectsCase(getApi: () => BridgeApi, trustedOrigin: string): void {
  test(TEST_CASE_METADATA.title, async () => {
    const api: BridgeApi = getApi();
    const workspaceRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_WORKSPACE_PROJECT_ROOT;
    assert.ok(workspaceRoot, 'the workspace project fixture root is configured');
    const scannedFolderPaths: readonly string[] = ['client', 'shared', 'bridge-protocol'].map((folder: string): string => path.join(workspaceRoot, folder));
    const directFolders: readonly WorkspaceProjectInfo[] = api.getWorkspaceFolders('workspace', scannedFolderPaths) as unknown as readonly WorkspaceProjectInfo[];
    const expectedProjectTree: unknown = [{ name: path.basename(workspaceRoot), subfolders: PROJECTS }];
    assert.deepStrictEqual(projectTree(directFolders), expectedProjectTree);

    const connectionUrl: string = await vscode.commands.executeCommand('codaigram-bridge.copyConnectionUrl') as string;
    const client: BridgeClient = createBridgeClient(connectionUrl, trustedOrigin, (url, origin) =>
        new NodeWebSocket(url, { headers: { Origin: origin } }) as unknown as BridgeSocket,
    );
    try {
      const wireFolders: readonly WorkspaceProjectInfo[] = await client.getFolders('codaigram', scannedFolderPaths) as readonly WorkspaceProjectInfo[];
      const expectedProjectTree: unknown = [
        { name: 'client', subfolders: [] },
        { name: 'shared', subfolders: [] },
        { name: 'bridge-protocol', subfolders: [] },
      ];
      assert.deepStrictEqual(projectTree(wireFolders), expectedProjectTree);
    } finally {
      await client.close();
    }
  });

}
