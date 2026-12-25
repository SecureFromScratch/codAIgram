import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { cpSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

interface ScannedTestT {
  readonly group: string;
  readonly name: string;
  readonly description: string;
  readonly prompt: string;
  readonly prompts: readonly unknown[];
  readonly sourceFile: { readonly workspaceFolder: string; readonly path: string };
  readonly modifiedAt: string;
  readonly flowFile: { readonly workspaceFolder: string; readonly path: string };
}

interface ScannerStateT {
  payload: unknown;
}

test('scans regular test files that are not split into case modules', async () => {
  const temporaryDirectory: string = mkdtempSync(path.join(os.tmpdir(), 'codaigram-regular-test-files-'));
  const mockProjectPath: string = path.join(temporaryDirectory, 'mock-regular-tests');
  const fixturePath: string = path.resolve('tests/test-fixtures/mock-regular-tests');
  const state: ScannerStateT = { payload: undefined };
  cpSync(fixturePath, mockProjectPath, { recursive: true });

  const server: Server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      if (request.url?.endsWith('/updateTests')) state.payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end('{"updated":2}');
    });
  });

  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const serverUrl: string = `http://127.0.0.1:${String(address.port)}`;
    await new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, [
        path.resolve('dist/index.js'),
        'mock-regular-tests',
        mockProjectPath,
        '--types',
        'test',
        '--server-url',
        serverUrl,
        '--logfile',
        path.join(temporaryDirectory, 'scanner.log'),
      ], { stdio: 'pipe' });
      const output: Buffer[] = [];
      child.stdout.on('data', (chunk: Buffer) => output.push(chunk));
      child.stderr.on('data', (chunk: Buffer) => output.push(chunk));
      child.once('error', reject);
      child.once('close', (code: number | null) => {
        if (code === 0) resolve();
        else reject(new Error(`Scanner exited with ${String(code)}: ${Buffer.concat(output).toString('utf8')}`));
      });
    });

    const scannedTests: readonly ScannedTestT[] = state.payload as readonly ScannedTestT[];
    assert.deepEqual(scannedTests.map((item: ScannedTestT) => ({
      group: item.group,
      name: item.name,
      description: item.description,
      prompt: item.prompt,
      prompts: item.prompts,
      sourcePath: item.sourceFile.path,
      flowPath: item.flowFile.path,
    })), [
      {
          group: 'fixture---regular',
          name: 'adds-values-through-it',
          description: 'adds values through it',
          prompt: '',
          prompts: [],
          sourcePath: 'tests/fixture---regular.test.ts',
          flowPath: 'tests/fixture---regular.test.2.flow.json',
        },
      {
          group: 'fixture---regular',
          name: 'adds-values-through-test',
          description: 'adds values through test',
          prompt: '',
          prompts: [],
          sourcePath: 'tests/fixture---regular.test.ts',
          flowPath: 'tests/fixture---regular.test.1.flow.json',
        },
    ]);

    scannedTests.forEach((item: ScannedTestT) => {
      assert.equal(item.sourceFile.workspaceFolder, 'mock-regular-tests');
      assert.equal(item.flowFile.workspaceFolder, 'mock-regular-tests');
      assert.equal(item.modifiedAt, statSync(path.join(mockProjectPath, item.sourceFile.path)).mtime.toISOString());
      const flowPath: string = path.join(mockProjectPath, item.flowFile.path);
      const flow: unknown = JSON.parse(readFileSync(flowPath, 'utf8')) as unknown;
      assert.ok(typeof flow === 'object' && flow !== null && 'testname' in flow);
      assert.equal(flow.testname, item.description);
      assert.equal(flow.testType, null);
      assert.ok('calls' in flow && Array.isArray(flow.calls));
      assert.equal(flow.calls.length, 1);
      assert.equal(flow.calls[0].call, 'add');
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve()));
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
