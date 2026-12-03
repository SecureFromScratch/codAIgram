import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from "node:assert/strict";
import type { Server } from "node:net";
import { test } from "node:test";
import { createApp } from "../../../dist/app.js";
import { INITIAL_CLASSES, MemoryClassRepository } from "../../../dist/memory-class-repository.js";
import type { ClassDetails } from "../../../dist/memory-repository.js";
import { loggedFetch } from "../../../dist/server_utils.js";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "returns every class and its complete details",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/16 11:45", text: "this is the server's response to getClasses. obviously not in the new format - there's an isPartial field there... this could be starting from the tests - check server api tests that they expect a state field and not isPartial. this will propagate to all tests relying on isPartial - change to state field" },
      { when: "2026/11/15 09:35", text: "add a server api test: the route getClasses returns all classes and their details (no separate classesDetails call is needed)" },
      { when: "2026/11/16 14:38", text: "getClasses() currently returns a lot of historical information that it shouldn't: the origin, change time etc should only be in the lastChange field. The correct way: getClassesHistory returns changes history, per selected class. getClasses only returns changes for the latest change, as list in the end." },
    ],
  }
};

const CATALOG: ClassDetails = {
  name: "Catalog",
  methods: [{ 
    name: "find", 
    overloads: [[{ arg: "name", t: "string" }]] 
  }],
  relations: [{
    kind: "REF",
    name: "entries",
    target: "Entry",
    many: true
  }],
  };

export function registerGetClassesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const repository: MemoryClassRepository = new MemoryClassRepository();
    await repository.updateClasses("mock-project", [CATALOG]);
    const server: ReturnType<ReturnType<typeof createApp>["listen"]> = createApp(repository).listen(0, "127.0.0.1");
    try {
      await new Promise<void>((resolve) => server.once("listening", resolve));
      const address: ReturnType<Server["address"]> = server.address();
            const assertionValue1: unknown = address && typeof address !== "string";
assert.ok(assertionValue1);
      const response: Response = await loggedFetch(`http://127.0.0.1:${String(address.port)}/api/mock-project/getClasses`);
      assert.equal(response.status, 200);
      const result: { classes: readonly ClassDetails[] } = await response.json() as { classes: readonly ClassDetails[] };
      const actual: readonly ClassDetails[] = result.classes;
      const expected: readonly ClassDetails[] = [...INITIAL_CLASSES, CATALOG].sort((left: ClassDetails, right: ClassDetails) => left.name.localeCompare(right.name));
      assert.deepEqual(actual, expected);
            const assertionValue2: unknown = actual.find((item: ClassDetails) : unknown => item.name === 'Class')?.state;
assert.equal(assertionValue2, 'partial');
            const assertionValue3: unknown = actual.every((item: ClassDetails) : unknown => !('isPartial' in item));
assert.ok(assertionValue3);
            const assertionValue4: unknown = !('state' in CATALOG);
assert.ok(assertionValue4);
      for (const item of actual) {
                const assertionValue5: unknown = !('origin' in item);
assert.ok(assertionValue5);
                const assertionValue6: unknown = !('changedAt' in item);
assert.ok(assertionValue6);
        for (const member of item.methods) {
                    const assertionValue7: unknown = !('origin' in member);
assert.ok(assertionValue7);
                    const assertionValue8: unknown = !('changedAt' in member);
assert.ok(assertionValue8);
          for (const overload of member.overloads) {
            for (const field of overload) {
                        const assertionValue9: unknown = !('origin' in field);
assert.ok(assertionValue9);
                        const assertionValue10: unknown = !('changedAt' in field);
assert.ok(assertionValue10);
            }
          }
        }
        for (const relation of item.relations) {
                    const assertionValue11: unknown = !('origin' in relation);
assert.ok(assertionValue11);
                    const assertionValue12: unknown = !('changedAt' in relation);
assert.ok(assertionValue12);
        }
      }
    } finally {
      await closeServer(server);
    }
  });
}

function closeServer(server: Server): Promise<void> {
  return new Promise<void>(function closeServerExecutor(resolve, reject): void {
    server.close(function closeServerCallback(error?: Error): void {
      // UNTRUST-ALLOW-NULLISH: Node's Server.close callback uses undefined to represent successful closure; this test distinguishes that success sentinel from an Error.
      if (error === undefined) resolve();
      else reject(error);
    });
  });
}
