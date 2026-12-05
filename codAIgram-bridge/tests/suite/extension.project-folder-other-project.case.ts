import * as assert from 'node:assert';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { createBridgeClient } from '@codaigram/bridge-protocol';
import type { BridgeClient, BridgeSocket } from '@codaigram/bridge-protocol';
import NodeWebSocket from 'ws';
import type { TestCaseMetadata } from '../testCaseMetadata';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'rejects a work folder belonging to a different project',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'A project-scoped scan request naming a valid folder from another project receives a work_folder_not_in_project error.' }],
  },
};

export function registerOtherProjectWorkFolderCase(trustedOrigin: string): void {
  test(TEST_CASE_METADATA.title, async () => {
    const workspaceRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_WORKSPACE_PROJECT_ROOT;
    assert.ok(workspaceRoot, 'the workspace project fixture root is configured');
    const connectionUrl: string = await vscode.commands.executeCommand('codaigram-bridge.copyConnectionUrl') as string;
    const client: BridgeClient = createBridgeClient(connectionUrl, trustedOrigin, (url, origin) =>
        new NodeWebSocket(url, { headers: { Origin: origin } }) as unknown as BridgeSocket,
    );
    try {
      const computedResult = (): Promise<unknown> => client.scanForTests('project-one', [path.join(workspaceRoot, 'packages', 'project-two')]);
      const expectedWorkFolderScopeError: RegExp = /work_folder_not_in_project/u;
      await assert.rejects(
        computedResult,
        expectedWorkFolderScopeError,
      );
    } finally {
      await client.close();
    }
  });
}

