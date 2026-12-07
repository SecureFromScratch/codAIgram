import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { FILE_TYPE_CLASS, FILE_TYPE_TEST, parseScannerArguments } from '../dist/cli-arguments.js';

test('requires an explicit scan type when parsing scanner arguments', () => {
  const fixtureDirectory: string = mkdtempSync(path.join(os.tmpdir(), 'scanner-cli-types-'));
  try {
    const parsedArguments: ReturnType<typeof parseScannerArguments> = parseScannerArguments([
      'scan-type-fixture',
      fixtureDirectory,
      '--types',
      'class,test',
    ]);
    assert.deepEqual(parsedArguments.fileTypes, [FILE_TYPE_CLASS, FILE_TYPE_TEST]);
    assert.throws(() => parseScannerArguments(['scan-type-fixture', fixtureDirectory]), /The --types flag is required[\s\S]*Usage: scanner/u);
  } finally {
    rmSync(fixtureDirectory, { recursive: true, force: true });
  }
});

test('stops on an unknown scanner argument and prints usage', () => {
  const fixtureDirectory: string = mkdtempSync(path.join(os.tmpdir(), 'scanner-cli-unknown-'));
  try {
    const scannerPath: string = fileURLToPath(new URL('../dist/index.js', import.meta.url));
    const result: ReturnType<typeof spawnSync> = spawnSync(process.execPath, [
      scannerPath,
      'unknown-argument-fixture',
      fixtureDirectory,
      '--types',
      'class',
      '--mystery-option',
    ], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Unknown scanner argument: --mystery-option/);
    assert.match(result.stderr, /Usage: scanner <project-name> <folder\[,folder\.\.\.\]>/);
  } finally {
    rmSync(fixtureDirectory, { recursive: true, force: true });
  }
});
