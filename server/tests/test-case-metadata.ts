export interface PromptHistoryEntry {
  when: string;
  text: string;
}

export interface TestCaseMetadata {
  title: string;
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration' | 'vscodeApiMock' | 'vscodeHostIntegration';
  prompt: {
    availability: 'available';
    history: PromptHistoryEntry[];
    [archivedField: string]: unknown;
  };
}
