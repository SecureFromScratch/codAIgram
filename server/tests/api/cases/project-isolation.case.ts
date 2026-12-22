import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from "node:assert/strict";
import type { Server } from "node:net";
import { test } from "node:test";
import { createApp } from "../../../dist/app.js";
import { MemoryClassRepository } from "../../../dist/memory-class-repository.js";
import type { ClassDetailsT } from "../../../dist/memory-repository.js";
import { classDetailsToUpdate } from "../../firestore/firestore_case_support.js";
import { loggedFetch } from "../../../dist/server_utils.js";
import { classDetailsFromJson, classDetailsFromResponseJson } from '../support/class-history-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "stores and returns class inventories separately for each project",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 09:35", text: "All server API calls use a project name first. Seed mock-project and another, then verify each gets only its own classes in separate Firestore tenant collections." }],
  },
};

const CLASSES_OF_MOCK_TEST_PROJECT: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  classDetailsFromJson({
    name: "Task",
    component: '',
    methods: [{ name: "complete", overloads: [{ args: [] }] }],
    relations: [
      {
        kind: "OWNS",
        name: "contract",
        target: "TaskContract",
        many: false,
      },
    ],
  }),
  classDetailsFromJson({
    name: "TaskContract",
    component: '',
    methods: [{
      name: "isSatisfied",
      overloads: [{ args: [{ arg: "task", t: "Task" }] }],
    }],
    relations: [],
  }),
]);

const CLASSES_OF_MOCK_TEST_PROJECT_TWO: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  classDetailsFromJson({
    name: "Task",
    component: '',
    methods: [{
      name: "archive",
      overloads: [{ args: [{ arg: "reason", t: "string" }] }],
    }],
    relations: [],
  }),
  classDetailsFromJson({
    name: "ClassDetails",
    component: '',
    methods: [{ name: "getSummary", overloads: [{ args: [] }] }],
    relations: [],
  }),
]);

export function registerProjectIsolationCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const server: ReturnType<ReturnType<typeof createApp>["listen"]> =
      createApp(new MemoryClassRepository()).listen(0, "127.0.0.1");
    try {
      await new Promise<void>((resolve) => server.once("listening", resolve));
      const address: ReturnType<Server["address"]> = server.address();
      assert.ok(address && typeof address !== "string");
      const base: string = `http://127.0.0.1:${String(address.port)}/api`;

      async function updateClasses(
        projectName: string,
        classes: readonly ClassDetailsT[],
      ): Promise<void> {
        const response: Response = await loggedFetch(
          `${base}/${projectName}/updateClasses`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              origin: { kind: "scan", name: "test-scanner", version: "v1" },
              classes: classes.map(classDetailsToUpdate),
          }),
          },
        );
        assert.equal(response.status, 200);
      }

      async function getClasses(projectName: string): Promise<ClassDetailsT[]> {
        const response: Response = await loggedFetch(
          `${base}/${projectName}/getClasses`,
        );
        assert.equal(response.status, 200);
        return classDetailsFromResponseJson(await response.json());
      }

      await updateClasses("mock-project", CLASSES_OF_MOCK_TEST_PROJECT);
      await updateClasses("another", CLASSES_OF_MOCK_TEST_PROJECT_TWO);

      const mockProjectClasses: ClassDetailsT[] = await getClasses("mock-project");
      const expectedMockProjectClasses: ClassDetailsT[] = [...CLASSES_OF_MOCK_TEST_PROJECT].sort((left, right) => left.name.exposeUnchecked().localeCompare(right.name.exposeUnchecked()));
      assert.deepEqual(
        mockProjectClasses,
        expectedMockProjectClasses,
      );
      const anotherProjectClasses: ClassDetailsT[] = await getClasses("another");
      const expectedAnotherProjectClasses: ClassDetailsT[] = [...CLASSES_OF_MOCK_TEST_PROJECT_TWO].sort((left, right) => left.name.exposeUnchecked().localeCompare(right.name.exposeUnchecked()));
      assert.deepEqual(
        anotherProjectClasses,
        expectedAnotherProjectClasses,
      );
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error?: Error) => {
        if (error) reject(error);
          else resolve();
      }));
    }
  });
}

