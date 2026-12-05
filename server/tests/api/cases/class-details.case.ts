import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from "node:assert/strict";
import { loggedFetch } from "../../../dist/server_utils.js";
import type { Server } from "node:net";
import { test } from "node:test";
import { createApp } from "../../../dist/app.js";
import { MemoryClassRepository } from "../../../dist/memory-class-repository.js";
import type { ClassDetails } from "../../../dist/memory-repository.js";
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
    const connections: ClassDetails = {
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
      
    };
    await repository.updateClasses("mock-project", [connections]);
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
            classNames: ["ClassDiagram", "Class", "RelationshipSource", "Unknown"],
          }),
        },
      );
      assert.equal(response.status, 200);
      const result: readonly ClassDetails[] = await response.json() as readonly ClassDetails[];
      const returnedClassNames: string[] = result.map((item) : string => item.name);
      const expectedClassNames: string[] = ["ClassDiagram", "Class", "RelationshipSource"];
      assert.deepEqual(returnedClassNames, expectedClassNames);
      const partialClassState: string | undefined = result.find((item: ClassDetails) : unknown => item.name === 'Class')?.state;
      assert.equal(partialClassState, 'partial');
      const legacyIsPartialFieldIsAbsent: boolean = result.every((item: ClassDetails) : unknown => !('isPartial' in item));
      assert.ok(legacyIsPartialFieldIsAbsent);
      const relationshipSource: ClassDetails | undefined = result.find((item: ClassDetails) : unknown => item.name === "RelationshipSource");
      assert.deepEqual(relationshipSource?.relations, connections.relations);
      const returnedTopLevelComponents: string[] = result.map((item: ClassDetails) : string => String(item.component));
      assert.deepEqual(returnedTopLevelComponents, ['', '', '']);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error?: Error) =>
          error ? reject(error) : resolve(),
        ),
      );
    }
  });
}
