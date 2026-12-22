declare namespace Mocha {
  interface Context {
    timeout(milliseconds: number): void;
  }
}

declare namespace vscode {
  namespace workspace {
    const workspaceFolders: readonly WorkspaceFolder[] | undefined;
  }

  interface WorkspaceFolder {
    readonly name: string;
  }
}

declare const process: {
  readonly env: Readonly<Record<string, string | undefined>>;
};

declare const assert: {
  fail(message: string): never;
  equal(actual: unknown, expected: unknown): void;
};

declare function test(name: string, callback: (this: Mocha.Context) => Promise<void>): void;

const TEST_CASE_METADATA = {
  title: 'reads the live visual host workspace',
  testType: 'vscodeHostIntegration',
  prompt: { availability: 'available', history: [] },
};

export function registerLiveVisualHostCase(): void {
  test(TEST_CASE_METADATA.title, async function (this: Mocha.Context): Promise<void> {
    this.timeout(180_000);
    const readyFilePath: string | undefined = process.env.CODAIGRAM_LIVE_HOST_READY_FILE;
    const stopFilePath: string | undefined = process.env.CODAIGRAM_LIVE_HOST_STOP_FILE;
    const expectedProjectPath: string | undefined = process.env.CODAIGRAM_LIVE_PROJECT_PATH;
    if (!readyFilePath || !stopFilePath || !expectedProjectPath) assert.fail('The live visual host requires ready, stop, and project paths.');
    const folders: readonly vscode.WorkspaceFolder[] | undefined = vscode.workspace.workspaceFolders;
    if (!folders || folders.length !== 1) assert.fail('The live visual host requires exactly one workspace folder.');
    assert.equal(folders[0].name, 'mock-testproject');
  });
}
