import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { runProjectScopedMockChatScenario } from './chat-bridge-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'sends only the current project folder to the mock bridge',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Open an unrelated VS Code workspace folder while working on mock-project. Configure bridge-mock to accept only cwd=/workspace/mock-project and no additional workFolders, then verify the prompt response is returned.' }],
  },
};

export function registerProjectScopedMockBridgeCase(): void {
  test(TEST_CASE_METADATA.title, runProjectScopedMockChatScenario);
}
