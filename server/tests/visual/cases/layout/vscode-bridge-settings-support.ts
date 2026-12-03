import assert from "node:assert/strict";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Locator } from "playwright";
import { page } from "../../test-support.js";
import type { TestCaseMetadata } from "../../../test-case-metadata.js";

interface BridgeTestHook {
  isVscodeBridgeConnected: () => boolean;
  isVscodeBridgeConfigured: () => boolean;
  workspacesLastFetchTimestamp: () => number;
}

interface BridgeTestState {
  connection: "connected" | "disconnected";
  configuration: "configured" | "unconfigured";
  lastFetch: number;
}
type WorkspaceSelectionT = "selected" | "not-selected";
interface WorkspaceSelectionState {
  readonly name: string;
  readonly selection: WorkspaceSelectionT;
}

type WindowWithBridgeHookT = Window & { __app: BridgeTestHook };
interface RunningMock {
  process: ChildProcessWithoutNullStreams;
  connectionUrl: string;
  configPath: string;
  port: number;
}

const MOCK_TOKEN: string = "visual-test-token";
const UPDATED_MOCK_TOKEN: string = "updated-visual-test-token";
const WORKSPACE_TIMESTAMP: number = 1_900_000_000_000;
const WORKSPACE_NAMES: readonly [string, string, string, string, string] = [
  "CodAIgram",
  "Shared TypeScript Libraries",
  "BuildGates_ts",
  "vv_ts",
  "TypeScript Samples",
];
const TRUSTED_TEST_ORIGIN: string = "http://127.0.0.1:41731";
const UPDATED_WORKSPACE_NAMES: readonly [string, string] = ["Updated CodAIgram", "New Shared Workspace"];

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "connects the project settings popup to the VS Code bridge and shows workspaces",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/19 09:35", text: "Clicking the project settings gear opens a popup. When the VS Code bridge is not connected it contains a bridge-link textbox. Entering the bridge-mock URL and clicking Connect connects and replaces the textbox with the available VS Code workspaces. Add helper methods isVscodeBridgeConnected(), isVscodeBridgeConfigured(), and workspacesLastFetchTimestamp() for tests." }],
  },
};

export const WORKSPACE_REFRESH_TEST_CASE_METADATA: TestCaseMetadata = {
  title: "reopening bridge settings fetches the workspace list after the bridge restarts",
  prompt: {
    availability: "available",
    history: [{ 
      when: "2026/11/19 09:35", 
      text: "Add a test: after connecting to the VS Code bridge, opening the settings button shows available workspaces. Close the popup, restart mock-bridge with a different config file and workspace folders, then reopen settings and verify the new workspace list appears." 
    }],
  },
};

export const WORKSPACE_SELECTION_TEST_CASE_METADATA: TestCaseMetadata = {
  title: "persists only the first selected VS Code workspace when settings are reopened",
  prompt: {
    availability: "available",
    history: [{ 
      when: "2026/11/21 09:35", 
      text: "Expand the workspace selection persistence test to five folders, deselect four, close and reopen settings without reconnecting, and verify only the first folder remains selected." 
    }],
  },
};

export const WORKSPACE_SELECTION_LAST_TEST_CASE_METADATA: TestCaseMetadata = {
  title: "persists only the last selected VS Code workspace when settings are reopened",
  prompt: {
    availability: "available",
    history: [{ 
      when: "2026/11/21 09:35", 
      text: "Repeat the five-folder workspace selection persistence test, keeping only the last folder selected and verifying that only it remains selected after closing and reopening settings without reconnecting." 
    }],
  },
};

export const WORKSPACE_SELECTION_NEXT_TO_LAST_TEST_CASE_METADATA: TestCaseMetadata = {
  title: "persists only the next-to-last selected VS Code workspace when settings are reopened",
  prompt: {
    availability: "available",
    history: [{ 
      when: "2026/11/21 09:35", 
      text: "Repeat the five-folder workspace selection persistence test, keeping only the next-to-last folder selected and verifying that only it remains selected after closing and reopening settings without reconnecting." 
    }],
  },
};

export const WORKSPACE_SELECTION_THIRD_AND_FOURTH_TEST_CASE_METADATA: TestCaseMetadata = {
  title: "persists the third and fourth selected VS Code workspaces when settings are reopened",
  prompt: {
    availability: "available",
    history: [{ 
      when: "2026/11/21 09:35", 
      text: "Repeat the five-folder workspace selection persistence test, keeping only the third and fourth folders selected and verifying that only those folders remain selected after closing and reopening settings without reconnecting." 
    }],
  },
};

export const WORKSPACE_SELECTION_ADD_FOLDER_TEST_CASE_METADATA: TestCaseMetadata = {
  title: "preserves selected VS Code folders when a folder is added in the middle",
  prompt: {
    availability: "available",
    history: [{ 
      when: "2026/11/21 09:35", 
      text: "After selecting folders, replace the mock bridge with a new folder list containing one added in the middle. Reopen settings, reconnect with the new link, and verify only the previously selected folders remain selected." 
    }],
  },
};

export const WORKSPACE_SELECTION_REMOVE_UNSELECTED_FOLDER_TEST_CASE_METADATA: TestCaseMetadata = {
  title: "preserves selected VS Code folders when an unselected middle folder is removed",
  prompt: {
    availability: "available",
    history: [{ 
      when: "2026/11/21 09:35", 
      text: "After selecting folders, replace the mock bridge with a new folder list that removes an unselected folder from the middle. Reopen settings, reconnect with the new link, and verify only the previously selected folders remain selected." 
    }],
  },
};

export const WORKSPACE_SELECTION_REMOVE_SELECTED_FOLDER_TEST_CASE_METADATA: TestCaseMetadata = {
  title: "drops a removed selected VS Code folder while preserving the remaining selection",
  prompt: {
    availability: "available",
    history: [{ 
      when: "2026/11/21 09:35", 
      text: "After selecting multiple folders, replace the mock bridge with a new folder list that removes one selected folder. Reopen settings, reconnect with the new link, and verify the removed folder is absent and only the still-available selected folder remains selected." 
    }],
  },
};

export const WORKSPACE_SELECTION_RELOAD_TEST_CASE_METADATA: TestCaseMetadata = {
  title: "restores the VS Code bridge connection and workspace selection without reconnecting after reload",
  prompt: {
    availability: "available",
    history: [{ 
      when: "2026/11/21 09:35", 
      text: "Change the page-reload workspace test to expect the bridge connection and selected folders to be restored without entering the bridge link or reconnecting." 
    }],
  },
};

export const WORKSPACE_SELECTION_AGENT_CYCLE_TEST_CASE_METADATA: TestCaseMetadata = {
  title: "cycles workspace selection from unselected to agent to folder",
  prompt: {
    availability: "available",
    history: [{ 
      when: "2026/11/23 09:35", 
      text: "After connecting to the bridge, unselected folders show an empty checkbox. A configured-agent folder becomes a robot on first click and a folder on second click; a folder without configured chat ability becomes a folder immediately." 
    }],
  },
};

export async function runVscodeBridgeSettingsScenario(): Promise<void> {
    const mock: RunningMock = await startMockBridge();
    try {
      await page.reload();
      const selector: Locator = page.getByRole("combobox", { name: "Current project" });
      const settings: Locator = page.getByRole("button", { name: "Project settings" });
      await selector.waitFor();
      await selector.hover();
      await settings.click();

      const dialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
      const bridgeLink: Locator = dialog.getByRole("textbox", { name: "VS Code bridge link" });
      await bridgeLink.waitFor({ state: "visible" });
      const disconnectedState: BridgeTestState = {
        connection: "disconnected",
        configuration: "unconfigured",
        lastFetch: 0,
      };
            const assertionValue1: unknown = await readBridgeHelpers();
assert.deepEqual(assertionValue1, disconnectedState);

      await bridgeLink.fill(mock.connectionUrl);
      await dialog.getByRole("button", { name: "Connect" }).click();
      await Promise.all(WORKSPACE_NAMES.map((name: string) : Promise<void> => dialog.getByText(name, { exact: true }).waitFor({ state: "visible" })));
            const assertionValue2: unknown = await bridgeLink.count();
assert.equal(assertionValue2, 0);
            const assertionValue3: unknown = await dialog.getByRole("list").locator("li strong").allTextContents();
const assertionValue1: unknown = [...WORKSPACE_NAMES];
assert.deepEqual(assertionValue3, assertionValue1);

      const connectedState: BridgeTestState = await readBridgeHelpers();
      assert.equal(connectedState.connection, "connected");
      assert.equal(connectedState.configuration, "configured");
            const assertionValue4: unknown = connectedState.lastFetch > disconnectedState.lastFetch;
assert.ok(assertionValue4);
            const assertionValue5: unknown = connectedState.lastFetch <= Date.now();
assert.ok(assertionValue5);

      await dialog.getByRole("button", { name: "Close VS Code bridge settings" }).click();
      await selector.hover();
      await settings.click();
      const reopenedDialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
            const assertionValue6: unknown = await reopenedDialog.getByRole("textbox", { name: "VS Code bridge link" }).count();
assert.equal(assertionValue6, 0);
            const assertionValue7: unknown = await reopenedDialog.getByRole("list").locator("li strong").allTextContents();
const assertionValue2: unknown = [...WORKSPACE_NAMES];
assert.deepEqual(assertionValue7, assertionValue2);
    } finally {
      await page.reload();
      await stopMockBridge(mock.process);
      unlinkSync(mock.configPath);
    }
}

export async function runVscodeBridgeWorkspaceRefreshScenario(): Promise<void> {
    const firstMock: RunningMock = await startMockBridge(WORKSPACE_NAMES);
    let replacementMock: RunningMock | undefined;
    try {
      await page.reload();
      const selector: Locator = page.getByRole("combobox", { name: "Current project" });
      const settings: Locator = page.getByRole("button", { name: "Project settings" });
      await selector.waitFor();
      await selector.hover();
      await settings.click();
      const dialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
      await dialog.getByRole("textbox", { name: "VS Code bridge link" }).fill(firstMock.connectionUrl);
      await dialog.getByRole("button", { name: "Connect" }).click();
      await dialog.getByText(WORKSPACE_NAMES[0], { exact: true }).waitFor({ state: "visible" });
      const originalFetch: number = (await readBridgeHelpers()).lastFetch;

      await dialog.getByRole("button", { name: "Close VS Code bridge settings" }).click();
      await stopMockBridge(firstMock.process);
      replacementMock = await startMockBridge(UPDATED_WORKSPACE_NAMES, firstMock.port, UPDATED_MOCK_TOKEN);

      await selector.hover();
      await settings.click();
      const reopenedDialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
      const replacementLink: Locator = reopenedDialog.getByRole("textbox", { name: "VS Code bridge link" });
      await replacementLink.waitFor({ state: "visible", timeout: 10_000 });
      await replacementLink.fill(replacementMock.connectionUrl);
      await reopenedDialog.getByRole("button", { name: "Connect" }).click();
      await reopenedDialog.getByText(UPDATED_WORKSPACE_NAMES[0], { exact: true }).waitFor({ state: "visible", timeout: 10_000 });
            const assertionValue8: unknown = await reopenedDialog.getByRole("list").locator("li strong").allTextContents();
const assertionValue3: unknown = [...UPDATED_WORKSPACE_NAMES];
assert.deepEqual(assertionValue8, assertionValue3);
      const refreshedState: BridgeTestState = await readBridgeHelpers();
      assert.equal(refreshedState.connection, "connected");
            const assertionValue9: unknown = refreshedState.lastFetch > originalFetch;
assert.ok(assertionValue9);
    } finally {
      await page.reload();
      await stopMockBridge(firstMock.process);
      unlinkSync(firstMock.configPath);
      if (replacementMock) {
        await stopMockBridge(replacementMock.process);
        unlinkSync(replacementMock.configPath);
      }
    }
}

export async function runFirstWorkspaceSelectionScenario(): Promise<void> {
  await runWorkspaceSelectionPersistenceScenario([WORKSPACE_NAMES[0]]);
}

export async function runLastWorkspaceSelectionScenario(): Promise<void> {
  await runWorkspaceSelectionPersistenceScenario([WORKSPACE_NAMES[4]]);
}

export async function runNextToLastWorkspaceSelectionScenario(): Promise<void> {
  await runWorkspaceSelectionPersistenceScenario([WORKSPACE_NAMES[3]]);
}

export async function runMiddleWorkspaceSelectionScenario(): Promise<void> {
  await runWorkspaceSelectionPersistenceScenario([WORKSPACE_NAMES[2], WORKSPACE_NAMES[3]]);
}

export async function runVscodeBridgeWorkspaceAgentCycleScenario(): Promise<void> {
    const mock: RunningMock = await startMockBridge(WORKSPACE_NAMES);
    try {
      await page.evaluate(() => window.localStorage.removeItem("codaigram.vscodeBridgeWorkspaceUris"));
      await page.reload();
      const selector: Locator = page.getByRole("combobox", { name: "Current project" });
      await selector.waitFor();
      await selector.hover();
      await page.getByRole("button", { name: "Project settings" }).click();
      const dialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
      await dialog.getByRole("textbox", { name: "VS Code bridge link" }).fill(mock.connectionUrl);
      await dialog.getByRole("button", { name: "Connect" }).click();
      await Promise.all(WORKSPACE_NAMES.map((name: string) : Promise<void> => dialog.getByText(name, { exact: true }).waitFor({ state: "visible" })));
      const codexIcon: Locator = dialog.locator(".vscode-workspace-list li").nth(0).locator(".workspace-selection-icon");
      const plainIcon: Locator = dialog.locator(".vscode-workspace-list li").nth(2).locator(".workspace-selection-icon");
            const assertionValue10: unknown = await codexIcon.innerText();
assert.equal(assertionValue10, "☐");
            const assertionValue11: unknown = await plainIcon.innerText();
assert.equal(assertionValue11, "☐");
      await dialog.getByRole("button", { 
        name: `Cycle selection for ${WORKSPACE_NAMES[0]}` 
      }).click();
            const assertionValue12: unknown = await codexIcon.innerText();
assert.equal(assertionValue12, "🤖");
      await dialog.getByRole("button", { 
        name: `Cycle selection for ${WORKSPACE_NAMES[0]}` 
      }).click();
            const assertionValue13: unknown = await codexIcon.innerText();
assert.equal(assertionValue13, "📁");
      await dialog.getByRole("button", { 
        name: `Cycle selection for ${WORKSPACE_NAMES[2]}` 
      }).click();
            const assertionValue14: unknown = await plainIcon.innerText();
assert.equal(assertionValue14, "📁");
    } finally {
      await page.evaluate(() => window.localStorage.removeItem("codaigram.vscodeBridgeWorkspaceUris"));
      await page.reload();
      await stopMockBridge(mock.process);
      unlinkSync(mock.configPath);
    }
}

export async function runWorkspaceAddFolderScenario(): Promise<void> {
  await runWorkspaceFolderRefreshScenario(
    WORKSPACE_NAMES,
    ["CodAIgram", "Shared TypeScript Libraries", "Added Workspace", "BuildGates_ts", "vv_ts", "TypeScript Samples"],
    ["Shared TypeScript Libraries", "vv_ts"],
    ["Shared TypeScript Libraries", "vv_ts"],
  );
}

export async function runWorkspaceRemoveUnselectedFolderScenario(): Promise<void> {
  await runWorkspaceFolderRefreshScenario(
    WORKSPACE_NAMES,
    ["CodAIgram", "Shared TypeScript Libraries", "vv_ts", "TypeScript Samples"],
    ["Shared TypeScript Libraries", "vv_ts"],
    ["Shared TypeScript Libraries", "vv_ts"],
  );
}

export async function runWorkspaceRemoveSelectedFolderScenario(): Promise<void> {
  await runWorkspaceFolderRefreshScenario(
    WORKSPACE_NAMES,
    ["CodAIgram", "BuildGates_ts", "vv_ts", "TypeScript Samples"],
    ["Shared TypeScript Libraries", "vv_ts"],
    ["vv_ts"],
  );
}

async function runWorkspaceFolderRefreshScenario(
  initialFolders: readonly string[],
  replacementFolders: readonly string[],
  initiallySelected: readonly string[],
  expectedSelected: readonly string[],
): Promise<void> {
    const initialMock: RunningMock = await startMockBridge(initialFolders);
    let replacementMock: RunningMock | undefined;
    try {
      await page.reload();
      const selector: Locator = page.getByRole("combobox", { name: "Current project" });
      const settings: Locator = page.getByRole("button", { name: "Project settings" });
      await selector.waitFor();
      await selector.hover();
      await settings.click();
      const dialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
      await dialog.getByRole("textbox", { name: "VS Code bridge link" }).fill(initialMock.connectionUrl);
      await dialog.getByRole("button", { name: "Connect" }).click();
      await Promise.all(initialFolders.map((name: string) : Promise<void> => dialog.getByRole("checkbox", { name }).waitFor({ state: "visible" })));
      await setSelectedWorkspaceNames(dialog, initialFolders, initiallySelected);
            const assertionValue15: unknown = await getSelectedWorkspaceNames(dialog);
const assertionValue4: unknown = [...initiallySelected];
assert.deepEqual(assertionValue15, assertionValue4);

      await dialog.getByRole("button", { name: "Close VS Code bridge settings" }).click();
      await stopMockBridge(initialMock.process);
      replacementMock = await startMockBridge(replacementFolders);
      assert.notEqual(replacementMock.connectionUrl, initialMock.connectionUrl);

      await selector.hover();
      await settings.click();
      const refreshedDialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
      const replacementLink: Locator = refreshedDialog.getByRole("textbox", { name: "VS Code bridge link" });
      await replacementLink.waitFor({ state: "visible", timeout: 10_000 });
      await replacementLink.fill(replacementMock.connectionUrl);
      await refreshedDialog.getByRole("button", { name: "Connect" }).click();
      await Promise.all(replacementFolders.map((name: string) : Promise<void> => refreshedDialog.getByRole("checkbox", { name }).waitFor({ state: "visible" })));
            const assertionValue16: unknown = await refreshedDialog.getByRole("list").locator("li strong").allTextContents();
const assertionValue5: unknown = [...replacementFolders];
assert.deepEqual(assertionValue16, assertionValue5);
            const assertionValue17: unknown = await getSelectedWorkspaceNames(refreshedDialog, replacementFolders);
const assertionValue6: unknown = [...expectedSelected];
assert.deepEqual(assertionValue17, assertionValue6);
    } finally {
      await page.reload();
      await stopMockBridge(initialMock.process);
      unlinkSync(initialMock.configPath);
      if (replacementMock) {
        await stopMockBridge(replacementMock.process);
        unlinkSync(replacementMock.configPath);
      }
    }
}

async function setSelectedWorkspaceNames(dialog: Locator, allNames: readonly string[], selectedNames: readonly string[]): Promise<void> {
  for (const name of allNames) {
    const checkbox: Locator = dialog.getByRole("checkbox", { name });
    if (selectedNames.includes(name) && !await checkbox.isChecked()) await checkbox.check();
  }
  for (const name of allNames) {
    const checkbox: Locator = dialog.getByRole("checkbox", { name });
    if (!selectedNames.includes(name) && await checkbox.isChecked()) await checkbox.uncheck();
  }
}

async function runWorkspaceSelectionPersistenceScenario(selectedNames: readonly string[]): Promise<void> {
    const mock: RunningMock = await startMockBridge(WORKSPACE_NAMES);
    try {
      await page.reload();
      const selector: Locator = page.getByRole("combobox", { name: "Current project" });
      const settings: Locator = page.getByRole("button", { name: "Project settings" });
      await selector.waitFor();
      await selector.hover();
      await settings.click();
      const dialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
      await dialog.getByRole("textbox", { name: "VS Code bridge link" }).fill(mock.connectionUrl);
      await dialog.getByRole("button", { name: "Connect" }).click();

      await Promise.all(WORKSPACE_NAMES.map((name: string) : Promise<void> => dialog.getByRole("checkbox", { name }).waitFor({ state: "visible" })));
      await setSelectedWorkspaceNames(dialog, WORKSPACE_NAMES, selectedNames);
            const assertionValue18: unknown = await getSelectedWorkspaceNames(dialog);
const assertionValue7: unknown = [...selectedNames];
assert.deepEqual(assertionValue18, assertionValue7);

      await dialog.getByRole("button", { name: "Close VS Code bridge settings" }).click();
      await selector.hover();
      await settings.click();
      const reopenedDialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
      await Promise.all(WORKSPACE_NAMES.map((name: string) : Promise<void> => reopenedDialog.getByRole("checkbox", { name }).waitFor({ state: "visible" })));
            const assertionValue19: unknown = await reopenedDialog.getByRole("list").locator("li strong").allTextContents();
const assertionValue8: unknown = [...WORKSPACE_NAMES];
assert.deepEqual(assertionValue19, assertionValue8);
            const assertionValue20: unknown = await getSelectedWorkspaceNames(reopenedDialog);
const assertionValue9: unknown = [...selectedNames];
assert.deepEqual(assertionValue20, assertionValue9);
    } finally {
      await page.reload();
      await stopMockBridge(mock.process);
      unlinkSync(mock.configPath);
    }
}

export async function runVscodeBridgeWorkspaceReloadSelectionScenario(): Promise<void> {
    const mock: RunningMock = await startMockBridge(WORKSPACE_NAMES);
    try {
      await page.evaluate(() => {
        window.localStorage.removeItem("codaigram.vscodeBridgeWorkspaceUris");
        window.localStorage.removeItem("codaigram.vscodeBridgeSession");
      });
      await page.reload();
      const selector: Locator = page.getByRole("combobox", { name: "Current project" });
      const settings: Locator = page.getByRole("button", { name: "Project settings" });
      await selector.waitFor();
      await selector.hover();
      await settings.click();
      const dialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
      await dialog.getByRole("textbox", { name: "VS Code bridge link" }).fill(mock.connectionUrl);
      await dialog.getByRole("button", { name: "Connect" }).click();

      await Promise.all(WORKSPACE_NAMES.map((name: string) : Promise<void> => dialog.getByRole("checkbox", { name }).waitFor({ state: "visible" })));
      await setSelectedWorkspaceNames(dialog, WORKSPACE_NAMES, [WORKSPACE_NAMES[0]]);
            const assertionValue21: unknown = await getSelectedWorkspaceNames(dialog);
const assertionValue10: unknown = [WORKSPACE_NAMES[0]];
assert.deepEqual(assertionValue21, assertionValue10);
      await dialog.getByRole("button", { name: "Close VS Code bridge settings" }).click();

      await page.reload();
      await selector.waitFor();
      await selector.hover();
      await settings.click();
      const reloadedDialog: Locator = page.getByRole("dialog", { name: "VS Code workspaces" });
      await reloadedDialog.locator(".vscode-workspace-list").waitFor({ state: "visible", timeout: 10_000 });
      const reloadedState: BridgeTestState = await readBridgeHelpers();
      assert.equal(reloadedState.connection, "connected", "the bridge should reconnect automatically after the page reload");
      assert.equal(reloadedState.configuration, "configured");
            const assertionValue22: unknown = await reloadedDialog.getByRole("textbox", { name: "VS Code bridge link" }).count();
assert.equal(assertionValue22, 0);
      await Promise.all(WORKSPACE_NAMES.map((name: string) : Promise<void> => reloadedDialog.getByRole("checkbox", { name }).waitFor({ state: "visible" })));
            const assertionValue23: unknown = await getSelectedWorkspaceNames(reloadedDialog);
const assertionValue11: unknown = [WORKSPACE_NAMES[0]];
assert.deepEqual(assertionValue23, assertionValue11);
    } finally {
      await page.evaluate(() => {
        window.localStorage.removeItem("codaigram.vscodeBridgeWorkspaceUris");
        window.localStorage.removeItem("codaigram.vscodeBridgeSession");
      });
      await page.reload();
      await stopMockBridge(mock.process);
      unlinkSync(mock.configPath);
    }
}

async function getSelectedWorkspaceNames(dialog: Locator, availableNames: readonly string[] = WORKSPACE_NAMES): Promise<string[]> {
  const selectionStates: WorkspaceSelectionState[] = await Promise.all(availableNames.map((name: string): Promise<WorkspaceSelectionState> => readWorkspaceSelectionState(dialog, name)));
  return selectionStates.filter((state: WorkspaceSelectionState) : unknown => state.selection === "selected").map((state: WorkspaceSelectionState) : string => state.name);
}

async function readWorkspaceSelectionState(dialog: Locator, name: string): Promise<WorkspaceSelectionState> {
  const checkbox: Locator = dialog.getByRole("checkbox", { name });
  const selection: WorkspaceSelectionT = await checkbox.isChecked() ? "selected" : "not-selected";
  return { name, selection };
}

async function readBridgeHelpers(): Promise<BridgeTestState> {
  return page.evaluate(readBridgeStateInPage);
}

function readBridgeStateInPage(): BridgeTestState {
  const hook: BridgeTestHook = (window as unknown as WindowWithBridgeHookT).__app;
  return {
    connection: hook.isVscodeBridgeConnected() ? "connected" : "disconnected",
    configuration: hook.isVscodeBridgeConfigured() ? "configured" : "unconfigured",
    lastFetch: hook.workspacesLastFetchTimestamp(),
  };
}

interface MockWorkspaceConfiguration {
  name: string;
  uri: string;
  index: number;
  configuredAgents: string[];
}

async function startMockBridge(workspaceNames: readonly string[] = WORKSPACE_NAMES, port: number = 0, token: string = MOCK_TOKEN): Promise<RunningMock> {
  const configPath: string = join(tmpdir(), `codaigram-bridge-mock-${process.pid}-${Date.now()}.json`);
  writeFileSync(configPath, JSON.stringify({
    authtoken: token,
    port,
    workspaceFolders: workspaceNames.map(createMockWorkspaceConfiguration),
    workspaceLastModified: WORKSPACE_TIMESTAMP,
    promptResponses: [],
    trustedOrigins: [TRUSTED_TEST_ORIGIN],
  }), "utf8");
  const mockProcess: ChildProcessWithoutNullStreams = spawn(process.execPath, [resolve("bridge-mock/dist/main.js"), configPath], { cwd: process.cwd(), stdio: "pipe" });
  const allocatedPort: number = await new Promise<number>((resolvePort, rejectPort): void => registerMockBridgeStartup(mockProcess, resolvePort, rejectPort));
  return {
    process: mockProcess,
    connectionUrl: `http://127.0.0.1:${allocatedPort}/${token}`,
    configPath,
    port: allocatedPort,
  };
}

interface MockBridgeStartupState {
  standardOutput: string;
  standardError: string;
  status: 'pending' | 'settled';
  startupTimeout: ReturnType<typeof setTimeout>;
  readonly resolvePort: (port: number) => void;
  readonly rejectPort: (error: Error) => void;
}

function registerMockBridgeStartup(
  mockProcess: ChildProcessWithoutNullStreams,
  resolvePort: (port: number) => void,
  rejectPort: (error: Error) => void,
): void {
  const state: MockBridgeStartupState = {
    standardOutput: "",
    standardError: "",
    status: 'pending',
    startupTimeout: setTimeout((): void => failMockBridgeStartup(mockProcess, state, new Error("Timed out waiting for bridge-mock to start.")), 10_000),
    resolvePort,
    rejectPort,
  };
  mockProcess.stdout.on("data", (chunk: Buffer): void => handleMockBridgeOutput(mockProcess, state, chunk));
  mockProcess.stderr.on("data", (chunk: Buffer): void => { state.standardError += chunk.toString(); });
  mockProcess.once("error", (error: Error): void => failMockBridgeStartup(mockProcess, state, error));
  mockProcess.once("exit", (): void => failMockBridgeStartup(mockProcess, state, new Error(state.standardError || "bridge-mock exited before it started.")));
}

function handleMockBridgeOutput(mockProcess: ChildProcessWithoutNullStreams, state: MockBridgeStartupState, chunk: Buffer): void {
  if (state.status === 'settled') return;
  state.standardOutput += chunk.toString();
  // UNTRUST-ALLOW-NULLISH: RegExp.exec returns null until bridge-mock prints its ready line, so this guard keeps startup pending while safely waiting for its allocated listener port.
  const match: RegExpExecArray | null = /listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(state.standardOutput);
  if (!match || !match[1]) return;
  state.status = 'settled';
  clearTimeout(state.startupTimeout);
  state.resolvePort(Number(match[1]));
}

function failMockBridgeStartup(mockProcess: ChildProcessWithoutNullStreams, state: MockBridgeStartupState, error: Error): void {
  if (state.status === 'settled') return;
  state.status = 'settled';
  clearTimeout(state.startupTimeout);
  mockProcess.kill();
  state.rejectPort(error);
}

function createMockWorkspaceConfiguration(name: string, index: number): MockWorkspaceConfiguration {
  return {
    name,
    uri: `file:///workspace/${name.replaceAll(" ", "-").toLowerCase()}`,
    index,
    configuredAgents: configuredAgentsForWorkspace(name),
  };
}

function configuredAgentsForWorkspace(name: string): string[] {
  if (name === WORKSPACE_NAMES[0]) return ["codex"];
  if (name === WORKSPACE_NAMES[1]) return ["claude"];
  return [];
}

async function stopMockBridge(mockProcess: ChildProcessWithoutNullStreams): Promise<void> {
  // UNTRUST-ALLOW-NULLISH: Node represents a still-running child process with null exit and signal codes; both null checks prevent killing or awaiting a process that has already exited.
  if (mockProcess.exitCode !== null || mockProcess.signalCode !== null) return;
  mockProcess.kill();
  await new Promise<void>((resolveStop) => mockProcess.once("exit", () => resolveStop()));
}
