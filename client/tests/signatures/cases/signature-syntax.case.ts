import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import ts from 'typescript';
import type { TestCaseMetadataT } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'has valid TypeScript syntax before Vite transforms it',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Check that the signature formatter source parses as TypeScript before Vite transforms it.' }],
  },
};

export function registerSignatureSyntaxCase(): void {
  it(TEST_CASE_METADATA.title, () => {
    const sourcePath: string = fileURLToPath(new URL('../../../src/signatures.ts', import.meta.url));
    const source: string = readFileSync(sourcePath, 'utf8');
    const parsedSource: ts.SourceFile = ts.createSourceFile(
      sourcePath,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS,
    );
    const syntaxErrors: readonly ts.Diagnostic[] = parsedSource.parseDiagnostics;
    expect(syntaxErrors.map((diagnostic: ts.Diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))).toEqual([]);
  });
}
