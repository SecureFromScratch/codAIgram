import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import { EventEmitter } from "node:events";
import type * as http from "node:http";
import { startLoopbackListener } from "../../src/listenerStartup";

type HttpServerListenT = typeof http.Server.prototype.listen;

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "rejects startup when the HTTP listener cannot bind",
  testType: 'internalApi',
  prompt: {
    availability: "unavailable",
    reason: "The test predates prompt provenance.",
    history: []
  }
};

export function registerListenerStartupCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const server: EventEmitter & Pick<http.Server, "listen" | "address"> = new EventEmitter() as EventEmitter & Pick<http.Server, "listen" | "address">;
    // UNTRUST-ALLOW-NULLISH: Node Server.address returns null before a listener is bound; this fake deliberately reproduces that external API state while exercising startup failure.
    server.address = () => null;
    server.listen = (() => {
      process.nextTick(() => server.emit("error", new Error("EACCES: listener could not bind.")));
      return server;
    }) as HttpServerListenT;

    const expectedStartedLoopbackListener: RegExp = /EACCES/u;
    await assert.rejects(startLoopbackListener(server as http.Server), expectedStartedLoopbackListener);
  });
}
