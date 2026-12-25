import { requireListeningPort } from '../../server-address.js';
import assert from 'node:assert/strict';
import type { Server } from 'node:net';
import { createApp } from '../../../dist/app.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import { loggedFetch } from '../../../dist/server_utils.js';
import type { TestDetails } from '../../../dist/memory-repository.js';

export interface TestSummary {
  group: string;
  name: string;
  description: string;
  lastChangedAt: string;
}

export const INITIAL_TESTS: TestDetails[] = [
    {
      group: 'model',
      name: 'keep',
      description: 'kept',
      prompt: 'keep prompt'
    },
    {
      group: 'model',
      name: 'edit',
      description: 'original',
      prompt: 'first prompt'
    },
  ];

export const UPDATED_TESTS: TestDetails[] = [
    {
      group: 'model',
      name: 'edit',
      description: 'revised',
      prompt: 'second prompt'
    },
    {
      group: 'model',
      name: 'new',
      description: 'new',
      prompt: 'new prompt'
    },
  ];

export async function withServer(run: (base: string) => Promise<void>): Promise<void> {
    const server: Server = createApp(new MemoryClassRepository()).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const port: number = requireListeningPort(server);
    try { await run(`http://127.0.0.1:${port}/api/mock-project`); }
    finally { await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve())); }
}

export async function post(base: string, route: string, body: unknown): Promise<Response> {
    return loggedFetch(`${base}/${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
}
