import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from "node:assert/strict";
import type { Server } from "node:net";
import { test } from "node:test";
import { createApp } from "../../../dist/app.js";
import { MemoryClassRepository } from "../../../dist/memory-class-repository.js";
import type { ClassDetailsT } from "../../../dist/memory-repository.js";
import { loggedFetch } from "../../../dist/server_utils.js";
import { classDetailsToUpdate } from "../../firestore/firestore_case_support.js";
import { classDetailsFromJson, classDetailsFromResponseJson } from '../support/class-history-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const BASE_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  classDetailsFromJson({ name: 'ClassDiagram', component: '', methods: [
    { name: 'addClass', overloads: [{ args: [{ arg: 'name', t: 'string' }, { arg: 'publicMethods', t: 'string[]' }] }] },
    { name: 'addPartialClass', overloads: [{ args: [{ arg: 'name', t: 'string' }] }] },
    { name: 'connectClasses', overloads: [{ args: [{ arg: 'from', t: 'string' }, { arg: 'to', t: 'string' }, { arg: 'connectionType', t: 'ConnectionType' }, { arg: 'arity', t: 'integer' }] }] },
    { name: 'recalcLayout', overloads: [{ args: [] }] },
  ], relations: [{ kind: 'OWNS', name: 'classes', target: 'Class', many: true }] }),
  classDetailsFromJson({ name: 'Class', component: '', methods: [], relations: [], state: 'partial' }),
]);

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

const CATALOG: ClassDetailsT = classDetailsFromJson({
  name: "Catalog",
  component: '',
  methods: [{ 
    name: "find", 
  overloads: [{ args: [{ arg: "name", t: "string" }] }] 
  }],
  relations: [{
    kind: "REF",
    name: "entries",
    target: "Entry",
    many: true
  }],
});

const FEATURE_ENTRY: ClassDetailsT = classDetailsFromJson({
  name: "FeatureEntry",
  component: 'feature',
  methods: [],
  relations: [],
});

export function registerGetClassesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const repository: MemoryClassRepository = new MemoryClassRepository();
    await repository.updateClassSnapshots("mock-project", [...BASE_CLASSES, CATALOG, FEATURE_ENTRY].map(classDetailsToUpdate), { kind: 'user', name: 'test', version: 'v1' });
    const server: ReturnType<ReturnType<typeof createApp>["listen"]> = createApp(repository).listen(0, "127.0.0.1");
    try {
      await new Promise<void>((resolve) => server.once("listening", resolve));
      const address: ReturnType<Server["address"]> = server.address();
      // UNTRUST-ALLOW-UNLOGGED-THROW: This test precondition fails before the request exists; node:test records the thrown error and stack in the case result, so application logging would misclassify test setup as an app event.
      if (!address || typeof address === "string") throw new Error("Expected the server to listen on a TCP port.");
      const response: Response = await loggedFetch(`http://127.0.0.1:${String(address.port)}/api/mock-project/getClasses?component=`);
      assert.equal(response.status, 200);
      const actual: readonly ClassDetailsT[] = classDetailsFromResponseJson(await response.json());
      const expected: readonly ClassDetailsT[] = [...BASE_CLASSES, CATALOG].sort((left: ClassDetailsT, right: ClassDetailsT) => left.name.exposeUnchecked().localeCompare(right.name.exposeUnchecked()));
      assert.deepEqual(actual, expected);
      const allComponentsResponse: Response = await loggedFetch(`http://127.0.0.1:${String(address.port)}/api/mock-project/getClasses`);
      const allComponents: readonly ClassDetailsT[] = classDetailsFromResponseJson(await allComponentsResponse.json());
      const actualComponentClassNames: string[] = allComponents.map((item: ClassDetailsT) : string => item.name.exposeUnchecked());
      const expectedComponentClassNames: string[] = [...expected.map((item: ClassDetailsT) : string => item.name.exposeUnchecked()), 'FeatureEntry'].sort((left: string, right: string) => left.localeCompare(right));
      assert.deepEqual(actualComponentClassNames, expectedComponentClassNames);
      const wildcardResponse: Response = await loggedFetch(`http://127.0.0.1:${String(address.port)}/api/mock-project/getClasses?component=*`);
      assert.equal(wildcardResponse.status, 200);
      const wildcardResult: readonly ClassDetailsT[] = classDetailsFromResponseJson(await wildcardResponse.json());
      assert.deepEqual(wildcardResult, allComponents);
      const featureResponse: Response = await loggedFetch(`http://127.0.0.1:${String(address.port)}/api/mock-project/getClasses?component=feature`);
      const featureResult: readonly ClassDetailsT[] = classDetailsFromResponseJson(await featureResponse.json());
      const featureClassNames: string[] = featureResult.map((item: ClassDetailsT) : string => item.name.exposeUnchecked());
      assert.deepEqual(featureClassNames, ["FeatureEntry"]);
      const partialClassState: unknown = actual.find((item: ClassDetailsT) : unknown => item.name.exposeUnchecked() === 'Class')?.state;
      assert.equal(partialClassState, 'partial');
      const everyClassOmitsLegacyIsPartial: unknown = actual.every((item: ClassDetailsT) : unknown => !('isPartial' in item));
      assert.ok(everyClassOmitsLegacyIsPartial);
      const catalogOmitsUnspecifiedState: unknown = !('state' in CATALOG);
      assert.ok(catalogOmitsUnspecifiedState);
      for (const item of actual) {
        const classOmitsPerClassOrigin: unknown = !('origin' in item);
        assert.ok(classOmitsPerClassOrigin);
        const classOmitsPerClassChangeTime: unknown = !('changedAt' in item);
        assert.ok(classOmitsPerClassChangeTime);
        for (const member of item.methods) {
          const methodOmitsPerMethodOrigin: unknown = !('origin' in member);
          assert.ok(methodOmitsPerMethodOrigin);
          const methodOmitsPerMethodChangeTime: unknown = !('changedAt' in member);
          assert.ok(methodOmitsPerMethodChangeTime);
          for (const overload of member.overloads) {
            for (const field of overload.args) {
              const fieldOmitsPerFieldOrigin: unknown = !('origin' in field);
              assert.ok(fieldOmitsPerFieldOrigin);
              const fieldOmitsPerFieldChangeTime: unknown = !('changedAt' in field);
              assert.ok(fieldOmitsPerFieldChangeTime);
            }
          }
        }
        for (const relation of item.relations) {
          const relationOmitsPerRelationOrigin: unknown = !('origin' in relation);
          assert.ok(relationOmitsPerRelationOrigin);
          const relationOmitsPerRelationChangeTime: unknown = !('changedAt' in relation);
          assert.ok(relationOmitsPerRelationChangeTime);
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
