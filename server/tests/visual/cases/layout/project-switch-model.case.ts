import assert from "node:assert/strict";
import type { Locator } from "playwright";
import { test } from "node:test";
import { page } from "../../test-support.js";
import type { TestCaseMetadata } from "../../../test-case-metadata.js";

function extractedServerTestCallback011(): {
  hookStatus: "unavailable";
  selectedProjectClass: "absent";
  previousProjectClass: "absent";
} | {
  hookStatus: "ready";
  selectedProjectClass: "present" | "absent";
  previousProjectClass: "present" | "absent";
} {
    const app: ModelTestHook | undefined = (window as WindowWithModelHookT).__app;
    if (!app) return {
      hookStatus: "unavailable",
      selectedProjectClass: "absent",
      previousProjectClass: "absent",
    };
    return {
      hookStatus: "ready",
      selectedProjectClass: app.tryGetModel("AnotherProjectClass").isOk() ? "present" : "absent",
      previousProjectClass: app.tryGetModel("ClassDiagram").isOk() ? "present" : "absent",
    };
  }



interface ProjectModelProbe {
  hookStatus: "ready" | "unavailable";
  selectedProjectClass: "present" | "absent";
  previousProjectClass: "present" | "absent";
}
interface ModelLookup { isOk: () => boolean }
interface ModelTestHook { tryGetModel: (name: string) => ModelLookup }
type WindowWithModelHookT = Window & { __app?: ModelTestHook };

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "switching projects updates the graph and current class model",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 09:35", text: "Add a visual test that changing the project combobox updates the graph and Model.current to the selected project's classes." }],
  },
};

export function registerProjectSwitchModelCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const selector: Locator = page.getByRole("combobox", { name: "Current project" });
    await page.locator('[data-class-name="ClassDiagram"]').waitFor();
    const initialModel: ProjectModelProbe = await readProjectModel();
    assert.equal(initialModel.selectedProjectClass, "absent");
    assert.equal(initialModel.previousProjectClass, "present");

    await selector.selectOption("another");
    await page.locator('[data-class-name="AnotherProjectClass"]').waitFor();
    await page.locator('[data-class-name="ClassDiagram"]').waitFor({ state: "detached" });

    const selectedModel: ProjectModelProbe = await readProjectModel();
        const assertionValue1: unknown = await selector.inputValue();
assert.equal(assertionValue1, "another");
    assert.equal(selectedModel.hookStatus, "ready");
    assert.equal(selectedModel.selectedProjectClass, "present");
    assert.equal(selectedModel.previousProjectClass, "absent");
  });
}

async function readProjectModel(): Promise<ProjectModelProbe> {
  return page.evaluate(extractedServerTestCallback011);
}
