import { WebSocket } from 'ws';
import type { BridgeSocket } from '@codaigram/bridge-protocol';

export function createMockBridgeSocket(url: string, origin: string): BridgeSocket {
  return new WebSocket(url, { headers: { Origin: origin } }) as unknown as BridgeSocket;
}
