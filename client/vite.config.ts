import { defineConfig } from 'vite';
import type { ProxyOptions } from 'vite';
import type { IncomingMessage } from 'node:http';
import { resolve } from 'node:path';

function logApiProxyFailure(error: Error, request: IncomingMessage): void {
  const timestamp: string = new Date().toISOString();
  const path: string = request.url ?? '/api';
  console.error(`[${timestamp}] [vite] http proxy error: ${path}\n${error.stack ?? error.message}`);
}

function configureApiProxy(proxy: Parameters<NonNullable<ProxyOptions['configure']>>[0]): void {
  proxy.on('error', logApiProxyFailure);
}

export default defineConfig({
  root: resolve(import.meta.dirname),
  optimizeDeps: {
    noDiscovery: true,
    include: [
      '@codemirror/commands',
      '@codemirror/state',
      '@codemirror/view',
      '@joint/core',
      'neverthrow',
      'react',
      'react-dom/client',
      'react/jsx-dev-runtime',
      'react/jsx-runtime',
    ],
  },
  resolve: {
    alias: {
      '@codaigram/bridge-protocol/client': resolve(import.meta.dirname, '../bridge-protocol/src/bridgeClient.ts'),
      '@codaigram/bridge-protocol/test-flow': resolve(import.meta.dirname, '../bridge-protocol/src/testFlow.ts'),
    },
  },
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        configure: configureApiProxy,
      },
    },
  },
});
