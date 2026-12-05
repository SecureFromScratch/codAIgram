import * as assert from 'node:assert';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { createBridgeClient } from '@codaigram/bridge-protocol';
import type { BridgeClient, BridgeSocket } from '@codaigram/bridge-protocol';
import NodeWebSocket from 'ws';
import type { TestCaseMetadata } from '../testCaseMetadata';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'rejects a work folder that does not exist for the current project',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'A project-scoped scan request naming a nonexistent work folder receives a workspace_folder_not_found error.' }],
  },
};

export function registerMissingProjectWorkFolderCase(trustedOrigin: string): void {
  test(TEST_CASE_METADATA.title, async () => {
    const workspaceRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_WORKSPACE_PROJECT_ROOT;
    assert.ok(workspaceRoot, 'the workspace project fixture root is configured');
    const connectionUrl: string = await vscode.commands.executeCommand('codaigram-bridge.copyConnectionUrl') as string;
    const client: BridgeClient = createBridgeClient(connectionUrl, trustedOrigin, (url, origin) =>
        new NodeWebSocket(url, { headers: { Origin: origin } }) as unknown as BridgeSocket,
    );
    try {
      const computedResult = (): Promise<unknown> => client.scanForTests('project-one', [path.join(workspaceRoot, 'packages', 'missing-project')]);
      const expectedWorkspaceFolderError: RegExp = /workspace_folder_not_found/u;
      await assert.rejects(
        computedResult,
        expectedWorkspaceFolderError,
      );
    } finally {
      await client.close();
    }
  });
}

