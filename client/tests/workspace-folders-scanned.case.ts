import { expect, it } from 'vitest';
import { createBridgeClient } from '../../bridge-protocol/src/bridgeClient';
import type { BridgeClient } from '../../bridge-protocol/src/bridgeClient';
import { startMock } from '../../bridge-mock/src/server';
import type { MockConfig } from '../../bridge-mock/src/config';
import { createMockBridgeSocket } from '../../bridge-mock/src/mockSocket';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { WorkspaceFolderT } from '../src/vscode-bridge/index';
import type { TestCaseMetadata } from './test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'returns every scanned workspace path for the selected project and excludes unscanned folders',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Return only workspace folders associated with the selected server project by scanner component names, including nested scanned project folders and excluding discovered but unscanned projects.' },
      { when: '2026/12/08 00:00', text: 'Use exact scanner-recorded folder paths. A five-folder VS Code tree includes three scanned folders: one loaded workspace root and two scanned project subfolders under the other loaded roots. Return those three and no unscanned projects.' },
    ],
  },
};

function workspaceFolder(name: string, uri: string, index: number, subfolders: readonly WorkspaceFolderT[] = []): WorkspaceFolderT {
  return {
    name,
    uri: `file:///${uri}`,
    index,
    configuredAgents: [],
    ...(subfolders.length > 0 ? { subfolders } : {}),
  };
}

export function registerWorkspaceFoldersScannedCase(): void {
  it(TEST_CASE_METADATA.title, registerWorkspaceFoldersScannedTest);
}

async function registerWorkspaceFoldersScannedTest(): Promise<void> {
  const clientFolder: WorkspaceFolderT = workspaceFolder('client', 'workspace/client', 0);
  const unscannedProject: WorkspaceFolderT = workspaceFolder('server', 'workspace/server', 1);
  const sharedFolder: WorkspaceFolderT = workspaceFolder('shared', 'workspace/group-a/shared', 0);
  const firstContainer: WorkspaceFolderT = workspaceFolder('group-a', 'workspace/group-a', 2, [sharedFolder]);
  const bridgeProtocolFolder: WorkspaceFolderT = workspaceFolder('bridge-protocol', 'workspace/group-b/bridge-protocol', 0);
  const secondContainer: WorkspaceFolderT = workspaceFolder('group-b', 'workspace/group-b', 3, [bridgeProtocolFolder]);
  const fifthWorkspace: WorkspaceFolderT = workspaceFolder('tools', 'workspace/tools', 4);
  const loadedFolders: readonly WorkspaceFolderT[] = [clientFolder, unscannedProject, firstContainer, secondContainer, fifthWorkspace];

  const config: MockConfig = {
    authtoken: 'scanner-association-test',
    workspaceFolders: loadedFolders,
    workspaceLastModified: 1,
    promptResponses: [],
    codeResponses: [],
    testFlowResponses: [],
    trustedOrigins: ['https://codai.example'],
  };
  const server: Server = await startMock(config);
  // UNTRUST-ALLOW-NULLISH: Node reports no address before binding and a string for pipe listeners; this fixture needs the TCP port, so preserve and reject both cases before opening its test client.
  const address: string | AddressInfo | null = server.address();
  // UNTRUST-ALLOW-UNLOGGED-THROW: This invariant failure is reported directly by the test runner as a setup error, and its explicit message identifies the exact local mock binding failure without needing duplicate logging.
  if (!address || typeof address === 'string') throw new Error('Mock bridge did not bind a TCP port.');
  const client: BridgeClient = createBridgeClient(`ws://127.0.0.1:${address.port}/scanner-association-test`, 'https://codai.example', createMockBridgeSocket);
  try {
    const scannedFolderPaths: readonly string[] = [clientFolder.uri, sharedFolder.uri, bridgeProtocolFolder.uri];
    const scannedFolders: readonly WorkspaceFolderT[] = await client.getFolders('codaigram', scannedFolderPaths);

    const scannedFolderNames: string[] = scannedFolders.map((folder: WorkspaceFolderT): string => folder.name);
    const expectedScannedFolderUris: readonly string[] = [clientFolder.uri, sharedFolder.uri, bridgeProtocolFolder.uri];
    const scannedFolderUris: string[] = scannedFolders.map((folder: WorkspaceFolderT): string => folder.uri);
    expect(scannedFolderNames).toEqual(['client', 'shared', 'bridge-protocol']);
    expect(scannedFolderUris).toEqual(expectedScannedFolderUris);
  } finally {
    await client.close();
    await closeMockServer(server);
  }
}

function closeMockServer(server: Server): Promise<void> {
  return new Promise<void>(function waitForServerClose(resolve: () => void, reject: (error: Error) => void): void {
    server.close(function completeServerClose(error: Error | undefined): void {
      if (error) reject(error);
      else resolve();
    });
  });
}
