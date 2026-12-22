import assert from "node:assert/strict";
import type { Server } from "node:net";
import { test } from "node:test";
import { createApp } from "../../../dist/app.js";
import { MemoryClassRepository } from "../../../dist/memory-class-repository.js";
import { loggedFetch } from "../../../dist/server_utils.js";
import type { ClassDetailsT } from "../../../dist/memory-repository.js";
import type { TestCaseMetadata } from "../../test-case-metadata.js";
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "creates an empty project and adds it to the project list",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 09:35", text: "Add the server API support needed to create a named empty project and include it in getProjects." }],
  },
};

export function registerCreateProjectCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const server: ReturnType<ReturnType<typeof createApp>["listen"]> = createApp(new MemoryClassRepository()).listen(0, "127.0.0.1");
    try {
      await new Promise<void>((resolve) => server.once("listening", resolve));
      const address: ReturnType<Server["address"]> = server.address();
      assert.ok(address && typeof address !== "string");
      const baseUrl: string = `http://127.0.0.1:${String(address.port)}/api`;
      const created: Response = await loggedFetch(`${baseUrl}/createProject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName: "VisualCreatedProject" }),
      });
      assert.equal(created.status, 201);
      const response: Response = await loggedFetch(`${baseUrl}/getProjects`);
      const projectNames: string[] = await response.json() as string[];
      const expectedProjectNames: string[] = ["VisualCreatedProject"];
      assert.deepEqual(projectNames, expectedProjectNames);
      const classesResponse: Response = await loggedFetch(`${baseUrl}/VisualCreatedProject/getClasses`);
      const result: { classes: unknown[] } = await classesResponse.json() as { classes: unknown[] };
      const expectedClassesInNewProject: ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([]);
      assert.deepEqual(result.classes, expectedClassesInNewProject);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error?: Error) => {
        if (error) reject(error);
          else resolve();
      }));
    }
  });
}
