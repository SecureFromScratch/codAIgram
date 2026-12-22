import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from "node:assert/strict";
import { loggedFetch } from "../../../dist/server_utils.js";
import type { Server } from "node:net";
import { test } from "node:test";
import { createApp } from "../../../dist/app.js";
import { MemoryClassRepository } from "../../../dist/memory-class-repository.js";
import { onlyForTests } from '@codaigram/shared/class-types';
import type { ClassDetailsT } from "../../../dist/memory-repository.js";
import { classDetailsToUpdate } from "../../firestore/firestore_case_support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "returns requested class details",
  testType: 'webapi',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/16 11:45", text: "this is the server's response to getClasses. obviously not in the new format - there's an isPartial field there... this could be starting from the tests - check server api tests that they expect a state field and not isPartial. this will propagate to all tests relying on isPartial - change to state field" },
    ],
  },
};
export function registerClassDetailsCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const repository: MemoryClassRepository = new MemoryClassRepository();
    const connections: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
      name: "RelationshipSource",
      component: '',
      methods: [],
      relations: [
        {
          kind: "OWNS",
          name: "owned",
          target: "OwnedClass",
          many: true,
        },
        {
          kind: "REF",
          name: "reference",
          target: "ReferencedClass",
          many: false,
        },
        {
          kind: "UNK",
          name: "unknown",
          target: "UnknownClass",
          many: true,
        },
      ],
      
    });
    await repository.updateClassSnapshots("mock-project", [classDetailsToUpdate(connections)], { kind: 'user', name: 'test', version: 'v1' });
    const server: ReturnType<ReturnType<typeof createApp>["listen"]> =
      createApp(repository).listen(0, "127.0.0.1");
    try {
      await new Promise<void>((resolve) =>
        server.once("listening", resolve),
      );
      const address: ReturnType<Server["address"]> = server.address();
      assert.ok(address && typeof address !== "string");
      const response: Response = await loggedFetch(
        `http://127.0.0.1:${String(address.port)}/api/mock-project/classesDetails`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            classNames: ["RelationshipSource", "Unknown"],
          }),
        },
      );
      assert.equal(response.status, 200);
      const responseBody: unknown = await response.json();
      if (!Array.isArray(responseBody)) throw new Error('Expected class details response array.');
      const result: readonly ClassDetailsT[] = responseBody.map((item: unknown): ClassDetailsT => onlyForTests.vv_ClassDetails.parse(item));
      const returnedClassNames: string[] = result.map((item) : string => item.name.exposeUnchecked());
      const expectedClassNames: string[] = ["RelationshipSource"];
      assert.deepEqual(returnedClassNames, expectedClassNames);
      const legacyIsPartialFieldIsAbsent: boolean = result.every((item: ClassDetailsT) : unknown => !('isPartial' in item));
      assert.ok(legacyIsPartialFieldIsAbsent);
      const relationshipSource: ClassDetailsT | undefined = result.find((item: ClassDetailsT) : unknown => item.name.exposeUnchecked() === "RelationshipSource");
      assert.deepEqual(relationshipSource?.relations, connections.relations);
      const returnedTopLevelComponents: string[] = result.map((item: ClassDetailsT) : string => String(item.component));
      assert.deepEqual(returnedTopLevelComponents, ['']);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error?: Error) =>
          error ? reject(error) : resolve(),
        ),
      );
    }
  });
}
