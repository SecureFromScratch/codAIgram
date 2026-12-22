import assert from "node:assert/strict";
import type { Locator, Response } from "playwright";
import { test } from "node:test";
import { logAndThrow } from "../../logging.js";
import { page, setVisualClasses } from "../../test-support.js";
import type { ClassDetailsT } from "../../../../dist/memory-repository.js";
import type { TestCaseMetadata } from "../../../test-case-metadata.js";
import { jsonRoute } from '../../support/json-route.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const PROJECT_NAME: string = "mock-project";
const STARTUP_CLASS: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
  name: "StartupVisibleClass",
  component: '',
  methods: [],
  relations: []
});

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "shows a class on startup when the selected project has classes",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/19 09:35", text: "Add a startup visual test: when getProjects returns at least one project and the first project is selected, if getClasses returns a non-empty collection, verify that at least one class appears in the graph." }],
  },
};

export function registerSelectedProjectShowsClassesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses([STARTUP_CLASS]);
    await page.route("**/api/getProjects", jsonRoute([PROJECT_NAME]));
    try {
      const projectsResponse: Promise<Response> = page.waitForResponse(
        (response: Response) => response.url().endsWith("/api/getProjects") && response.status() === 200,
      );
      const classesResponse: Promise<Response> = page.waitForResponse(
        (response: Response) => new URL(response.url()).pathname.endsWith(`/api/${PROJECT_NAME}/getClasses`) && response.status() === 200,
      );
      await page.reload();

      const selector: Locator = page.getByRole("combobox", { name: "Current project" });
      await selector.getByRole("option", { name: PROJECT_NAME, exact: true }).waitFor({ state: "attached" });
      const projectOptions: string[] = await selector.locator("option").allTextContents();
      const firstProject: string | undefined = projectOptions.at(0);
      assert.equal(firstProject, PROJECT_NAME);
      await page.waitForFunction((name: string) => {
        return document.querySelector<HTMLSelectElement>('select[aria-label="Current project"]')?.value === name;
      }, PROJECT_NAME);
       const selectedProjectName: string = await selector.inputValue();
       assert.equal(selectedProjectName, PROJECT_NAME);
      await projectsResponse;

      const response: Response = await classesResponse;
      const responseBody: unknown = await response.json();
      if (typeof responseBody !== "object" || !responseBody || !("classes" in responseBody) || !Array.isArray(responseBody.classes)) {
        logAndThrow(new Error("getClasses returned an invalid response body."));
      }
       const serverReturnedClassDetails: boolean = responseBody.classes.length > 0;
       assert.ok(serverReturnedClassDetails);
      await page.locator(".canvas [data-class-name]").first().waitFor({ state: "visible" });
       const classGraphContainsRenderedBox: boolean = await page.locator(".canvas [data-class-name]").count() > 0;
       assert.ok(classGraphContainsRenderedBox);
    } finally {
      await page.unroute("**/api/getProjects");
    }
  });
}
