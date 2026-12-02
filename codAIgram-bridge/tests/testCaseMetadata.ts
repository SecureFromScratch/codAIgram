export interface TestCaseMetadata {
  title: string;
  prompt: TestCasePrompt;
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration' | 'vscodeApiMock' | 'vscodeHostIntegration';
}

interface TestCasePrompt {
  availability: string;
  reason?: string;
  history: PromptHistoryEntry[];
}

interface PromptHistoryEntry {
  when: string;
  text: string;
}
