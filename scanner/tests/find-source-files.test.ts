import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { findSourceFiles } from '@codaigram/scan-shared';

export const TEST_CASE_METADATA = {
  title: 'excludes every generated dist-prefixed directory from source discovery',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [],
  },
};

test(TEST_CASE_METADATA.title, () => {
  const temporaryDirectory: string = mkdtempSync(path.join(tmpdir(), 'scanner-dist-directory-'));
  const sourceDirectory: string = path.join(temporaryDirectory, 'src');
  const generatedDirectory: string = path.join(temporaryDirectory, 'dist-custom-output');
  mkdirSync(sourceDirectory);
  mkdirSync(generatedDirectory);
  writeFileSync(path.join(sourceDirectory, 'source.ts'), 'export {};', 'utf8');
  writeFileSync(path.join(generatedDirectory, 'generated.ts'), 'test("duplicate", () => {});', 'utf8');
  try {
    const sourceFiles: readonly string[] = findSourceFiles(temporaryDirectory);
    const relativeSourceFiles: readonly string[] = sourceFiles.map((filePath: string): string => path.relative(temporaryDirectory, filePath).split(path.sep).join('/'));
    assert.deepEqual(relativeSourceFiles, ['src/source.ts']);
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
