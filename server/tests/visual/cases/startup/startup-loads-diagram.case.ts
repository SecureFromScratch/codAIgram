import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator, Request } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page, setVisualClasses } from "../../test-support.js";
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import type { ClassDetailsT } from "../../../../dist/memory-repository.js";
import { onlyForTests } from '@codaigram/shared/class-types';


function extractedServerTestCallback018(): void {
  const app: { selectClass: (name: string) => void } | undefined =
          (window as Window & { __app?: { selectClass: (name: string) => void } }).__app;
  if (!app) window.logAndThrow(new Error("Application command hook is unavailable."));
  app.selectClass("AuditTrail");
}


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "loads every class when the Classes page is selected",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "change client tests for classes - they should choose the classes page and see that ALL classes are fetched, not just specific classes (now it's only \"Class\", \"ClassDiagram\")" },
      { when: "2026/11/15 09:35", text: "with current workbench classes returned by server the client in classes-page does not display the classes graph - instead it displays \"Could not load class details. Check that the server is running and reload.\".\n1) ensure server/emulator/client in tests do not use same port numbers as used by workbench\n2) ensure this is not the case in the visual tests. if yes - add tests expecting a class graph." },
    ],
  },
};

const ALL_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: "AuditTrail",
    component: '',
    methods: [{ name: "recalcLayout", overloads: [{ args: [] }] }],
    relations: [{
      kind: "OWNS",
      name: "events",
      target: "AuditEvent",
      many: true,
    }],
    
  },
  {
    name: "AuditEvent",
    component: '',
    methods: [],
    relations: [],
    state: 'partial',
  },
  {
    name: "AuditSink",
    component: '',
    methods: [{ name: "record", overloads: [{ args: [] }] }],
    relations: [],
    
  },
]);

export function registerStartupLoadsDiagramCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    let getClassesRequestCount: number = 0;
    await setVisualClasses(ALL_CLASSES);
    const countRequest: (requestValue: Request) => void = (requestValue): void => {
      if (new URL(requestValue.url()).pathname.endsWith("/api/mock-project/getClasses") && requestValue.method() === "GET") getClassesRequestCount += 1;
    };
    page.on("request", countRequest);
    try {
      const request: Promise<Request> = page.waitForRequest(
        (requestValue) => new URL(requestValue.url()).pathname.endsWith("/api/mock-project/getClasses") && requestValue.method() === "GET",
      );
      await page.reload();
      await request;
      await page.getByRole("tab", { name: "Tests" }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole("tab", { name: "Classes" }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Classes');
      await page.locator('[data-class-name="AuditTrail"]').waitFor();
      assert.equal(getClassesRequestCount, 1);
      const classNames: readonly string[] = ALL_CLASSES.map((item: ClassDetailsT) : string => item.name.exposeUnchecked());
      const classBoxWaits: readonly Promise<void>[] = classNames.map((className: string) : Promise<void> => page.locator(`[data-class-name="${className}"]`).waitFor());
      await Promise.all(classBoxWaits);
      await page.evaluate(extractedServerTestCallback018);
      await page.waitForFunction(
        () => document.querySelector(".cm-content")?.textContent?.includes("recalcLayout()") === true,
      );
      const editorText: Awaited<ReturnType<Locator["textContent"]>> = await page
        .getByRole("textbox", { name: "Diagram text" })
        .textContent();
      const editorContainsRecalculateLayoutMethod: boolean | undefined = editorText?.includes("recalcLayout()");
      assert.ok(editorContainsRecalculateLayoutMethod);
    } finally {
      page.off("request", countRequest);
    }
  });
}
