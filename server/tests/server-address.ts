import type { Server } from 'node:net';

export function requireListeningPort(server: Server): number {
  const address: unknown = server.address();
  if (!address || typeof address !== 'object' || !('port' in address) || typeof address.port !== 'number') {
    // UNTRUST-ALLOW-UNLOGGED-THROW: This helper runs only during test setup, and the test runner reports this precise invariant failure directly without an application log.
    throw new Error('Expected the test server to be listening on a TCP port.');
  }
  return address.port;
}
