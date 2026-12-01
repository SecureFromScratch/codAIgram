import * as assert from 'node:assert';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { createBridgeClient } from '@codaigram/bridge-protocol';
import type { BridgeClient, BridgeSocket } from '@codaigram/bridge-protocol';
import NodeWebSocket from 'ws';
import type { BridgeApi } from './extension.helpers';
import type { TestCaseMetadata } from '../testCaseMetadata';

type WorkspaceProjectInfoT = {
  readonly name: string;
  readonly uri: string;
  readonly index: number;
  readonly configuredAgents: readonly string[];
  readonly subfolders?: readonly WorkspaceProjectInfoT[];
};
type WorkspaceProjectNodeT = {
  readonly name: string;
  readonly subfolders: readonly WorkspaceProjectNodeT[];
};

const NESTED_PROJECT: WorkspaceProjectNodeT = { name: 'nested-project', subfolders: [] };
const PROJECTS: readonly WorkspaceProjectNodeT[] = [
  { name: 'project-one', subfolders: [NESTED_PROJECT] },
  { name: 'project-two', subfolders: [] },
];

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'returns tsconfig project folders recursively from a workspace folder',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Return WorkspaceFolderInfo with recursively nested project folders for directories containing tsconfig.json.' }],
  },
};

function projectTree(folders: readonly WorkspaceProjectInfoT[]): readonly WorkspaceProjectNodeT[] {
  return folders.map((folder: WorkspaceProjectInfoT) => ({
    name: folder.name,
    subfolders: projectTree(folder.subfolders ?? []),
  }));
}

export function registerWorkspaceProjectsCase(getApi: () => BridgeApi, trustedOrigin: string): void {
  test(TEST_CASE_METADATA.title, async () => {
    const api: BridgeApi = getApi();
    const workspaceRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_WORKSPACE_PROJECT_ROOT;
    assert.ok(workspaceRoot, 'the workspace project fixture root is configured');
    const directFolders: readonly WorkspaceProjectInfoT[] = api.getWorkspaceFolders('workspace') as unknown as readonly WorkspaceProjectInfoT[];
    assert.deepStrictEqual(projectTree(directFolders), [{ name: path.basename(workspaceRoot), subfolders: PROJECTS }]);

    const connectionUrl: string = await vscode.commands.executeCommand('codaigram-bridge.copyConnectionUrl') as string;
    const client: BridgeClient = createBridgeClient(connectionUrl, trustedOrigin, (url, origin) =>
      new NodeWebSocket(url, { headers: { Origin: origin } }) as unknown as BridgeSocket,
    );
    try {
      const wireFolders: readonly WorkspaceProjectInfoT[] = await client.getFolders('project-one') as readonly WorkspaceProjectInfoT[];
      assert.deepStrictEqual(projectTree(wireFolders), [PROJECTS[0]]);
    } finally {
      await client.close();
    }
  });

}
