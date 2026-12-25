import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import type { Locator } from 'playwright';
import { logAndThrow, logVisualEvent } from '../../logging.js';
import { page, setVisualScannedFolders } from '../../test-support.js';
import { connectToBridgeFromSettings, openChatPanel } from '../../semantic-chat.js';
import { startLiveVscodeHost, stopLiveVscodeHost, type RunningLiveVscodeHost } from '../../support/live-vscode-host.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockWorkspace, type RunningMockBridge } from '../../support/mock-bridge.js';

export const CHAT_PROMPT: string = 'What is the type of the methods field in interface ClassDetails? reply only with the type, i.e. "number", "Date[]", etc';
export const LIVE_CHAT_PROMPT: string = 'Inspect src/classDetails/fixture---class-details.ts in the open workspace. What is the declared type of ClassDetails.methods? Reply with only the type.';
export const EXPECTED_CHAT_RESPONSE: string = 'ClassMember[]';
export const TEST_WORKSPACES: readonly MockWorkspace[] = [
  { 
    name: 'chat-ai-project', 
    uri: 'file:///workspace/chat-ai-project', 
    index: 0, 
    configuredAgents: ['codex'] 
  },
  { 
    name: 'chat-ai-secondary-project', 
    uri: 'file:///workspace/chat-ai-secondary-project', 
    index: 1,
    configuredAgents: ['codex']
  },
  { 
    name: 'chat-reference-project', 
    uri: 'file:///workspace/chat-reference-project', 
    index: 2 
  },
];
const PROJECT_SCOPED_WORKSPACES: readonly MockWorkspace[] = [
  {
    name: 'mock-project',
    uri: 'file:///workspace/mock-project',
    index: 0,
  },
  {
    name: 'another',
    uri: 'file:///workspace/another',
    index: 1,
  },
];

type LivePromptOutcomeT = 'response' | 'error';

export async function runDisconnectedChatScenario(): Promise<void> {
  const chat: Locator = await openChatPanel();
  await chat.getByRole('textbox', { name: 'Message' }).fill(CHAT_PROMPT);
  const sendButtonIsDisabledBeforeBridgeConnection: boolean = await chat.getByRole('button', { name: 'Send' }).isDisabled();
  assert.equal(sendButtonIsDisabledBeforeBridgeConnection, true);
  const bridgeConnectionPromptIsVisible: boolean = await chat.getByText('You must connect to vscode first', { exact: true }).isVisible();
  assert.ok(bridgeConnectionPromptIsVisible);
  await chat.getByRole('button', { name: 'Connect' }).click();
  await page.getByRole('dialog', { name: 'VS Code workspaces' }).waitFor({ state: 'visible' });
}

export async function runConnectedChatScenario(): Promise<void> {
  const mock: RunningMockBridge = await startMockBridgeWithFolders(TEST_WORKSPACES);
  try {
    await connectToBridgeFromSettings(mock.connectionUrl, {
      aiSupportingFolderNames: ['chat-ai-project'],
      workFolderNames: ['chat-reference-project'],
    });
    const chat: Locator = await openChatPanel();
    await chat.getByRole('textbox', { name: 'Message' }).fill(CHAT_PROMPT);
    const sendButtonIsEnabledAfterBridgeConnection: boolean = await chat.getByRole('button', { name: 'Send' }).isEnabled();
    assert.equal(sendButtonIsEnabledAfterBridgeConnection, true);
  } finally {
    await page.reload();
    await stopMockBridge(mock.process);
    removeMockBridgeConfig(mock.configPath);
  }
}

export async function runMockChatResponseScenario(): Promise<void> {
  const mock: RunningMockBridge = await startMockBridgeWithFolders(TEST_WORKSPACES, 0, [
    {
      prompt: CHAT_PROMPT,
      response: EXPECTED_CHAT_RESPONSE,
      expectedCwd: '/workspace/chat-ai-project',
      expectedWorkFolders: [
        '/workspace/chat-ai-secondary-project',
        '/workspace/chat-reference-project'
      ],
    },
  ]);
  try {
    await connectToBridgeFromSettings(mock.connectionUrl, {
      aiSupportingFolderNames: [
        'chat-ai-project',
        'chat-ai-secondary-project'
      ],
      workFolderNames: ['chat-reference-project'],
    });
    const chat: Locator = await openChatPanel();
    await chat.getByRole('textbox', { name: 'Message' }).fill(CHAT_PROMPT);
    await chat.getByRole('button', { name: 'Send' }).click();
    await chat.getByText(EXPECTED_CHAT_RESPONSE, { exact: true }).waitFor({ state: 'visible' });
    const mockBridgeResponseText: string = await chat.getByText(EXPECTED_CHAT_RESPONSE, { exact: true }).textContent() ?? '';
    assert.equal(mockBridgeResponseText, EXPECTED_CHAT_RESPONSE);
  } finally {
    await page.reload();
    await stopMockBridge(mock.process);
    removeMockBridgeConfig(mock.configPath);
  }
}

export async function runProjectScopedMockChatScenario(): Promise<void> {
  const mock: RunningMockBridge = await startMockBridgeWithFolders(PROJECT_SCOPED_WORKSPACES, 0, [
    {
      prompt: CHAT_PROMPT,
      response: EXPECTED_CHAT_RESPONSE,
      expectedCwd: '/workspace/mock-project',
      expectedWorkFolders: [],
    },
  ]);
  try {
    const project: string = await page.getByRole('combobox', { name: 'Current project' }).inputValue();
    assert.equal(project, 'mock-project');
    await connectToBridgeFromSettings(mock.connectionUrl, {
      aiSupportingFolderNames: [],
      workFolderNames: ['mock-project'],
    });
    const chat: Locator = await openChatPanel();
    await chat.getByRole('textbox', { name: 'Message' }).fill(CHAT_PROMPT);
    await chat.getByRole('button', { name: 'Send' }).click();
    await chat.getByText(EXPECTED_CHAT_RESPONSE, { exact: true }).waitFor({ state: 'visible' });
    const vscodeBridgeResponseText: string = await chat.getByText(EXPECTED_CHAT_RESPONSE, { exact: true }).textContent() ?? '';
    assert.equal(vscodeBridgeResponseText, EXPECTED_CHAT_RESPONSE);
  } finally {
    await page.reload();
    await stopMockBridge(mock.process);
    removeMockBridgeConfig(mock.configPath);
  }
}

export async function runLiveChatResponseScenario(): Promise<void> {
  const liveProjectName: string = 'mock-testproject';
  const mockTestProjectPath: string = resolve('scanner/tests/test-fixtures/mock-testproject');
  await setVisualScannedFolders([mockTestProjectPath], liveProjectName);
  await page.reload();
  await page.getByRole('combobox', { name: 'Current project' }).selectOption(liveProjectName);
  const host: RunningLiveVscodeHost = await startLiveVscodeHost();
  try {
    const workspaces: readonly string[] = await connectToBridgeFromSettings(host.connectionUrl, {
      aiSupportingFolderNames: ['mock-testproject'],
      workFolderNames: ['mock-testproject'],
    });
    const mockTestProjectIsOpenInVscode: boolean = workspaces.includes('mock-testproject');
    assert.ok(mockTestProjectIsOpenInVscode, 'The isolated VS Code host must have mock-testproject open.');
    const chat: Locator = await openChatPanel();
    await chat.getByRole('textbox', { name: 'Message' }).fill(LIVE_CHAT_PROMPT);
    await chat.getByRole('button', { name: 'Send' }).click();
    const response: Locator = chat.locator('[data-chat-role="assistant"]').last();
    const chatError: Locator = chat.getByRole('alert');
    const promptOutcome: LivePromptOutcomeT = await Promise.race([
      response.waitFor({ state: 'visible', timeout: 155_000 }).then(() => 'response' as const),
      chatError.waitFor({ state: 'visible', timeout: 155_000 }).then(() => 'error' as const),
    ]);
    if (promptOutcome === 'error') logAndThrow(new Error(`The live Codex request failed: ${(await chatError.innerText()).trim()}`));
    const actualResponse: string = (await response.textContent())?.trim() ?? '';
    if (actualResponse !== EXPECTED_CHAT_RESPONSE) {
      logVisualEvent('ERROR', `LIVE_CHAT_RESPONSE_MISMATCH expected=${JSON.stringify(EXPECTED_CHAT_RESPONSE)} actual=${JSON.stringify(actualResponse)}`);
    }
    assert.equal(actualResponse, EXPECTED_CHAT_RESPONSE);
  } finally {
    await stopLiveVscodeHost(host);
  }
}
