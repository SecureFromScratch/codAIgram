import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import ts from 'typescript';
import type { TestCaseMetadata } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'has valid TypeScript syntax before Vite transforms it',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Check that the signature formatter source parses as TypeScript before Vite transforms it.' }],
  },
};

export function registerSignatureSyntaxCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const sourcePath: string = fileURLToPath(new URL('../../../src/signatures/index.ts', import.meta.url));
    const source: string = readFileSync(sourcePath, 'utf8');
    const parsedSource: ts.SourceFile = ts.createSourceFile(
      sourcePath,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS,
    );
    const host: ts.CompilerHost = ts.createCompilerHost({});
    // UNTRUST-ALLOW-NULLISH: The compiler host returns undefined for source files outside this test's in-memory fixture so TypeScript can report the missing test input normally.
    host.getSourceFile = (fileName: string): ts.SourceFile | undefined => fileName === sourcePath ? parsedSource : undefined;
    const program: ts.Program = ts.createProgram([sourcePath], {}, host);
    const syntaxErrors: readonly ts.Diagnostic[] = program.getSyntacticDiagnostics(parsedSource);
    const syntaxMessages: readonly string[] = syntaxErrors.map((diagnostic: ts.Diagnostic): string =>
      ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
    const expectedSyntaxMessages: readonly string[] = [];
    expect(syntaxMessages).toEqual(expectedSyntaxMessages);
  });
}
