import type { ClassHistory, CurrentClass } from '../../dist/class-revision.js';
import type { ScannedFolderRecord, TestHistory, TestRecord } from '../../dist/memory-repository.js';
import assert from "node:assert/strict";
import type { Server } from "node:net";
import { after, before, beforeEach, type SuiteContext, type TestContext } from "node:test";
import { chromium, type Browser, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { createApp } from "../../dist/app.js";
import { MemoryClassRepository } from "../../dist/memory-class-repository.js";
import type { ClassDetailsT, ClassRepository, DatabaseClassChange, TestInventoryRepository } from "../../dist/memory-repository.js";
import { initializeVisualLog, logVisualEvent } from "./logging.js";
import { classDetailsToUpdate } from "../firestore/firestore_case_support.js";
import { onlyForTests } from '@codaigram/shared/class-types';

let browser: Browser | undefined;
let server: PreviewServer | undefined;
let api: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;
let repository: MemoryClassRepository = new MemoryClassRepository();
export let page: Page;

export const VISUAL_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: "ClassDiagram",
    component: '',
    methods: [
      {
        name: "addClass",
        overloads: [{ args: [{ arg: "name", t: "string" }, { arg: "publicMethods", t: "string[]" }] }]
      },
      {
        name: "addPartialClass",
        overloads: [{ args: [{ arg: "name", t: "string" }] }] 
      },
      {
        name: "connectClasses",
        overloads: [{ args: [
        { arg: "from", t: "string" },
        { arg: "to", t: "string" },
        { arg: "connectionType", t: "ConnectionType" },
        { arg: "arity", t: "integer" },
      ] }] 
      },
      { name: "recalcLayout", overloads: [{ args: [] }] },
    ],
    relations: [{
      kind: "OWNS",
      name: "classes",
      target: "Class",
      many: true 
    }],
    
  },
  {
    name: "Class",
    component: '',
    methods: [],
    relations: [],
    state: 'partial' 
  },
]);

class VisualMemoryRepository extends MemoryClassRepository {
  readonly #lastChange: DatabaseClassChange | undefined;

  constructor(lastChange?: DatabaseClassChange) {
    super();
    this.#lastChange = lastChange;
  }

  override async getLastClassChange(projectName: string): Promise<DatabaseClassChange | undefined> {
    if (projectName === "mock-project") return this.#lastChange;
    return;
  }
}

export async function setVisualClasses(classes: unknown, lastChange?: DatabaseClassChange): Promise<void> {
  const parsedClasses: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse(classes);
  repository = new VisualMemoryRepository(lastChange);
  await repository.updateClassSnapshots("mock-project", parsedClasses.map(classDetailsToUpdate), { kind: 'user', name: 'visual-fixture', version: 'v1' });
  await repository.updateTests("mock-project", [
    {
      group: "diagram",
      name: "renders-class",
      description: "renders a class diagram",
      prompt: "Render a class diagram." 
    },
    {
      group: "repository",
      name: "stores-details",
      description: "stores class details",
      prompt: "Store class details." 
    },
  ]);
  const otherProjectClasses: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
    { 
      name: "AnotherProjectClass", 
      component: '', 
      methods: [], 
      relations: [] },
  ]);
  await repository.updateClassSnapshots("another", otherProjectClasses.map(classDetailsToUpdate), { kind: 'user', name: 'visual-fixture', version: 'v1' });
}

export async function setVisualScannedFolders(paths: readonly string[], projectName: string = 'mock-project'): Promise<void> {
  await repository.updateScannedFolders(projectName, paths);
}

export async function setVisualTests(tests: Parameters<MemoryClassRepository['updateTests']>[1], projectName: string = 'mock-project'): Promise<void> {
  await repository.updateTests(projectName, tests);
}

export function visualApiBaseUrl(): string {
  assert.ok(api, 'the visual API server has started');
  const address: ReturnType<NonNullable<typeof api>['address']> = api.address();
  assert.ok(address && typeof address !== 'string');
  return `http://127.0.0.1:${String(address.port)}`;
}

const visualRepository: ClassRepository & TestInventoryRepository = {
  getProjects: () : Promise<string[]> => repository.getProjects(),
  createProject: (projectName) : Promise<void> => repository.createProject(projectName),
  getDetails: (projectName, names) : Promise<ClassDetailsT[]> => repository.getDetails(projectName, names),
  getClassSnapshots: (projectName, component) : Promise<CurrentClass[]> => repository.getClassSnapshots(projectName, component),
  getClassHistory: (projectName, names) : Promise<ClassHistory[]> => repository.getClassHistory(projectName, names),
  getRevisionIds: (projectName, howFarBack) : Promise<string[]> => repository.getRevisionIds(projectName, howFarBack),
  getLastClassChange: (projectName) : Promise<DatabaseClassChange | undefined> => repository.getLastClassChange(projectName),
  updateClassSnapshots: (projectName, classes, origin) : Promise<void> => repository.updateClassSnapshots(projectName, classes, origin),
  getScannedFolders: (projectName) : Promise<ScannedFolderRecord[]> => repository.getScannedFolders(projectName),
  updateScannedFolders: (projectName, folders) : Promise<void> => repository.updateScannedFolders(projectName, folders),
  getTests: (projectName) : Promise<TestRecord[]> => repository.getTests(projectName),
  getHistory: (projectName, identifiers) : Promise<TestHistory[]> => repository.getHistory(projectName, identifiers),
  updateTests: (projectName, tests) : Promise<void> => repository.updateTests(projectName, tests),
};

export const VISUAL_FIXTURE_METADATA: { prompt: { history: { when: string; text: string; }[]; }; } = {
  prompt: {
    history: [
      {
        when: "2026/11/15 09:35",
        text: "for the current test suite use this definition of ClassDiagvram:\nClassDiagram\n  addClass(name: string, publicMethods: string[])\n  addPartialClass(name: string)\n  connectClasses(from: string, to: string, connectionType: ConnectionType, arity: integer)\n  recalcLayout()\nOWNS classes: Class[]\n\nalso - Class is a partial class.\n\nall tests should be agains the in-memory storage so we control the content."
      },
    ],
  },
};

export function registerVisualLifecycle(): void {
  before(startVisualSuite);
  beforeEach(resetVisualTest);
  after(stopVisualSuite);
}

async function startVisualSuite(): Promise<void> {
    initializeVisualLog();
    logVisualEvent("INFO", "Starting visual test suite");
    await setVisualClasses(VISUAL_CLASSES);
    api = createApp(visualRepository).listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => api?.once("listening", resolve));
    const apiAddress: ReturnType<NonNullable<typeof api>["address"]> =
      api.address();
      assert.ok(apiAddress && typeof apiAddress !== "string");
    await build({
      configFile: "client/vite.config.ts",
      configLoader: "runner",
      mode: "test",
      define: { "import.meta.env.DEV": "true" },
    });
    server = await preview({
      configFile: "client/vite.config.ts",
      configLoader: "runner",
      preview: {
        host: "127.0.0.1",
        port: 41731,
        strictPort: true,
        proxy: { 
          "/api": `http://127.0.0.1:${String(apiAddress.port)}` 
        },
      },
    });
    const httpServer: PreviewServer["httpServer"] = server.httpServer;
    assert.ok(httpServer);
    const address: ReturnType<Server["address"]> = httpServer.address();
    assert.ok(address && typeof address !== "string");
    browser = await chromium.launch({ headless: true });
    page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    page.on("console", (message) : any => logVisualEvent(message.type().toUpperCase(), message.text()));
    page.on("pageerror", (error: Error) : any => logVisualEvent("ERROR", error.stack ?? error.message));
    page.setDefaultTimeout(5000);
    await page.goto(`http://127.0.0.1:${String(address.port)}/`);
    await page.locator(".canvas").first().waitFor({ timeout: 10000 });
}

async function resetVisualTest(context: TestContext | SuiteContext): Promise<void> {
  logVisualEvent("INFO", `Starting test: ${context.name}`);
  await page.evaluate(clearVisualStorageInBrowser);
  await setVisualClasses(VISUAL_CLASSES);
  await page.reload();
  await page.locator(".canvas").first().waitFor({ timeout: 10000 });
}

function clearVisualStorageInBrowser(): void {
  window.localStorage.removeItem("codaigram.editorPercent");
  window.localStorage.removeItem("codaigram.selectedProject");
  window.localStorage.removeItem("codaigram.vscodeBridgeSession");
}

async function stopVisualSuite(): Promise<void> {
    logVisualEvent("INFO", "Closing visual test suite");
    if (browser) await browser.close();
    if (server) await server.close();
    if (api)
      await closeVisualApi();
}

async function closeVisualApi(): Promise<void> {
  await new Promise<void>(function closeApiExecutor(resolve, reject): void {
    api?.close(function closeApiCallback(error?: Error): void {
      if (error) reject(error);
      else resolve();
    });
  });
}
