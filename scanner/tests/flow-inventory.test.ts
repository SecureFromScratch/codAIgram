import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import path from 'node:path';
import { test } from 'node:test';

export const TEST_CASE_METADATA: {
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  title: string;
  prompt: { availability: string; history: { when: string; text: string }[] };
} = {
  title: 'uploads a workspace-relative path for each generated test flow',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      {
        when: '2026/11/29 00:00',
        text: 'Add coverage proving the scanner sends the generated flow sidecar location with each test inventory record.',
      },
    ],
  },
};

test(TEST_CASE_METADATA.title, async () => {
  const temporaryDirectory: string = mkdtempSync(path.join(process.cwd(), 'temptest_flow-inventory-'));
  const casesDirectory: string = path.join(temporaryDirectory, 'src', 'cases');
  const serverState: { payload: unknown } = { payload: undefined };
  mkdirSync(casesDirectory, { recursive: true });
  writeFileSync(path.join(temporaryDirectory, 'src', 'model.test.ts'), 'export {};\n', 'utf8');
  writeFileSync(path.join(casesDirectory, 'sample.case.ts'), [
    "declare function it(name: string, callback: () => void): void;",
    "export const TEST_CASE_METADATA = { title: 'sample test', prompt: { availability: 'available', history: [] } };",
    'export function registerCase(): void { it(TEST_CASE_METADATA.title, () => { sampleCall(); }); }',
    'function sampleCall(): void {}',
  ].join('\n'), 'utf8');

  const server: Server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      if (request.url?.endsWith('/updateTests')) serverState.payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end('{"updated":1}');
    });
  });

  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    await new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, [
        path.resolve('dist/index.js'),
        'flow-fixture',
        path.join(temporaryDirectory, 'src'),
        '--types',
        'test',
        '--server-url',
        `http://127.0.0.1:${String(address.port)}`,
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

    assert.deepEqual(serverState.payload, [{
      group: 'model',
      name: 'sample',
      description: 'sample test',
      prompt: '',
      prompts: [],
      sourceFile: {
          workspaceFolder: 'src',
          path: 'cases/sample.case.ts',
        },
      modifiedAt: statSync(path.join(casesDirectory, 'sample.case.ts')).mtime.toISOString(),
      flowFile: {
          workspaceFolder: 'src',
          path: 'cases/sample.case.flow.json',
        },
    }]);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve()));
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
