export interface PromptHistoryEntry {
  when: string;
  text: string;
}

export interface TestPromptMetadata {
  availability: string;
  history: PromptHistoryEntry[];
  reason?: string;
}

export interface TestCaseMetadata {
  title: string;
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  prompt: TestPromptMetadata;
}
