/// <reference types="vite/client" />
import { useEffect, useRef, useState } from 'react';
import type { Diagram } from '../model/index';
import { classDetailsToDiagramSet, type ClassDetailsT } from '../class-projection/index';
import { logAndThrow } from '../client_utils/index';
import { readAppStorageValue, writeAppStorageValue } from '../app-storage/index';
import type { AppStorageKeyT, AppStorageReadT } from '../app-storage/index';
import { loadTestsInventory, type TestCaseDetails } from '../tests-inventory/index';
import { createProject as createProjectRequest, DEFAULT_PROJECT_NAME, loadProjectNames } from '../projects/index';
import { ClassWorkspaceModel } from '../class-model/index';
import { Model } from '../model-current/index';
import { bridgeConnectionFailureMessage, clearPersistedVscodeBridgeSession, connectToVscodeBridge, loadPersistedVscodeBridgeSession, savePersistedVscodeBridgeSession, type PersistedVscodeBridgeSession, type VscodeBridgeConnection, type WorkspaceFolderT } from '../vscode-bridge/index';
import { buildChatPromptOptions } from '../chat-workspace/index';
import type { GetCodeResultT } from '../bridge-protocol/index';
import type { TestFlow } from '../bridge-protocol/index';
import { SemanticsWorkspace } from '../semantics-workspace/index';
import type { ModeT, ChatPanelStateT, ProjectSettingsDialogStatusT, BridgeConnectionStatusT } from '../ui-state/index';
import { Topbar } from '../topbar/index';
import { ChatPanel } from '../chat-panel/index';
import type { EffectCleanupT } from '../ui-state/index';
import { loadClassDetails, loadComponentNames, loadScannedFolderPaths, type ClassInventory } from '../class-inventory-api/index';
import { Workspace } from '../classes-workspace/index';
import { TestsWorkspace, type TestFlowLoadStateT } from '../tests-workspace/index';
import { NewProjectDialog, VscodeBridgeSettingsDialog } from '../project-dialogs/index';
import { workspaceSelectionMode, findWorkspaceFolder, workspaceFolderUris, foldersScannedForProject, type WorkspaceSelectionModeT } from '../workspace-folders/index';
import type { BridgeRequestStatusT } from '../ui-state/index';
import type { ArchitecturalModule } from '../architecture/index';

export declare abstract class ApplicationShellModule extends ArchitecturalModule {}



interface RelatedPromptContext {
  readonly relatedFile: string;
  readonly relatedClass: string;
  readonly relatedMember: string }
const EMPTY_RELATED_PROMPT_CONTEXT: RelatedPromptContext = { relatedFile: '', relatedClass: '', relatedMember: '' };
type NewProjectDialogStatusT = 'open' | 'closed';












function chooseInitialProjectName(savedProjectName: string | undefined, sortedNames: readonly string[]): string {
  if (savedProjectName && sortedNames.includes(savedProjectName)) return savedProjectName;
  if (sortedNames.includes(DEFAULT_PROJECT_NAME)) return DEFAULT_PROJECT_NAME;
  return sortedNames.at(0) ?? '';
}




function loadVscodeWorkspaceSelection(): readonly string[] {
  try {
    const key: AppStorageKeyT = 'vscodeBridgeWorkspaceUris';
    const stored: AppStorageReadT = readAppStorageValue(key);
    if (stored.state === 'missing') return [];
    const parsed: unknown = JSON.parse(stored.value) as unknown;
    return Array.isArray(parsed) && parsed.every((uri: unknown) : boolean => typeof uri === 'string') ? parsed : [];
  } catch (error: unknown) {
    console.warn('Could not read saved VS Code workspace selections.', error);
    return [];
  }
}

function saveVscodeWorkspaceSelection(uris: readonly string[]): void {
  try {
    const key: AppStorageKeyT = 'vscodeBridgeWorkspaceUris';
    writeAppStorageValue(key, JSON.stringify(uris));
  } catch (error: unknown) {
    console.warn('Could not save VS Code workspace selections.', error);
  }
}

function loadSavedProjectName(): string | undefined {
  const storedProject: AppStorageReadT = readAppStorageValue('selectedProject');
  // UNTRUST-ALLOW-NULLISH: A missing or invalid persisted selection is intentionally represented as undefined so startup can choose the configured default project.
  if (storedProject.state !== 'present' || !/^[A-Za-z0-9_-]{1,100}$/u.test(storedProject.value)) return undefined;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  return storedProject.value;
}

function saveSelectedProjectName(projectName: string): void {
  try {
    writeAppStorageValue('selectedProject', projectName);
  } catch (error: unknown) {
    console.warn('Could not save the selected project.', error);
  }
}
















interface LoadedState {
  status: 'ready';
  text: string;
  diagram: Diagram | undefined;
}
type LoadStateT = { status: 'loading' } | { status: 'error' } | LoadedState;
type TestsLoadStateT = { status: 'loading' } | { status: 'error' } | { status: 'ready'; tests: readonly TestCaseDetails[] };











export function App() {
  const [state, setState]: [LoadStateT, React.Dispatch<React.SetStateAction<LoadStateT>>] = useState<LoadStateT>({ status: 'loading' });
  const [testsState, setTestsState]: [TestsLoadStateT, React.Dispatch<React.SetStateAction<TestsLoadStateT>>] = useState<TestsLoadStateT>({ status: 'loading' });
  const [testFlowState, setTestFlowState]: [TestFlowLoadStateT, React.Dispatch<React.SetStateAction<TestFlowLoadStateT>>] = useState<TestFlowLoadStateT>({ status: 'idle' });
  const [mode, setMode]: [ModeT, React.Dispatch<React.SetStateAction<ModeT>>] = useState<ModeT>('classes');
  const [chatState, setChatState]: [ChatPanelStateT, React.Dispatch<React.SetStateAction<ChatPanelStateT>>] = useState<ChatPanelStateT>('closed');
    const [askAboutHeader, setAskAboutHeader]: [React.ReactNode, React.Dispatch<React.SetStateAction<React.ReactNode>>] = useState<React.ReactNode>('');
  const [askAboutContext, setAskAboutContext]: [RelatedPromptContext, React.Dispatch<React.SetStateAction<RelatedPromptContext>>] = useState<RelatedPromptContext>(EMPTY_RELATED_PROMPT_CONTEXT);
  const [projectName, setProjectName]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  const [projects, setProjects]: [string[], React.Dispatch<React.SetStateAction<string[]>>] = useState<string[]>([]);
  // TEMPORARY COMPONENT FILTER FEATURE: '*' is the all-components default; other values reload and re-layout one component's graph.
  const [componentName, setComponentName]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('*');
  const [componentNames, setComponentNames]: [string[], React.Dispatch<React.SetStateAction<string[]>>] = useState<string[]>(['*', '']);
  const [projectsReady, setProjectsReady]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = useState<boolean>(false);
  const [newProjectDialog, setNewProjectDialog]: [NewProjectDialogStatusT, React.Dispatch<React.SetStateAction<NewProjectDialogStatusT>>] = useState<NewProjectDialogStatusT>('closed');
  const [projectSettingsDialog, setProjectSettingsDialog]: [ProjectSettingsDialogStatusT, React.Dispatch<React.SetStateAction<ProjectSettingsDialogStatusT>>] = useState<ProjectSettingsDialogStatusT>('closed');
  const [bridgeSession, setBridgeSession]: [PersistedVscodeBridgeSession | undefined, React.Dispatch<React.SetStateAction<PersistedVscodeBridgeSession | undefined>>] = useState<PersistedVscodeBridgeSession | undefined>(loadPersistedVscodeBridgeSession);
  const persistedBridgeSessionAtStartup: React.RefObject<PersistedVscodeBridgeSession | undefined> = useRef<PersistedVscodeBridgeSession | undefined>(bridgeSession);
  const [bridgeInput, setBridgeInput]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  const [bridgeConfigured, setBridgeConfigured]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = useState<boolean>(Boolean(bridgeSession));
  const [bridgeConnectionStatus, setBridgeConnectionStatus]: [BridgeConnectionStatusT, React.Dispatch<React.SetStateAction<BridgeConnectionStatusT>>] = useState<BridgeConnectionStatusT>('disconnected');
  const [bridgeRequestStatus, setBridgeRequestStatus]: [BridgeRequestStatusT, React.Dispatch<React.SetStateAction<BridgeRequestStatusT>>] = useState<BridgeRequestStatusT>('idle');
  const [bridgeWorkspaces, setBridgeWorkspaces]: [readonly WorkspaceFolderT[], React.Dispatch<React.SetStateAction<readonly WorkspaceFolderT[]>>] = useState<readonly WorkspaceFolderT[]>([]);
  const [selectedWorkspaceUris, setSelectedWorkspaceUris]: [readonly string[], React.Dispatch<React.SetStateAction<readonly string[]>>] = useState<readonly string[]>(loadVscodeWorkspaceSelection);
  const [selectedAgentUris, setSelectedAgentUris]: [readonly string[], React.Dispatch<React.SetStateAction<readonly string[]>>] = useState<readonly string[]>([]);
  const [workspaceTimestamp, setWorkspaceTimestamp]: [number, React.Dispatch<React.SetStateAction<number>>] = useState<number>(0);
  const [bridgeError, setBridgeError]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  // UNTRUST-ALLOW-NULLISH: The bridge client is absent before connecting and after disconnect; identity checks guard all client cleanup and state updates.
  const bridgeClient: React.RefObject<VscodeBridgeConnection['client'] | null> = useRef<VscodeBridgeConnection['client'] | null>(null);
  // UNTRUST-ALLOW-NULLISH: The disconnect subscription starts absent before connection and is cleared when the bridge client closes or the app unmounts, so null is its deliberate initial state.
  const bridgeDisconnectSubscription: React.RefObject<(() => void) | null> = useRef<(() => void) | null>(null);
  // UNTRUST-ALLOW-NULLISH: A pending flow is absent until a test is selected or while it is being loaded; bridge connect handlers check before sending it.
  const pendingTestFlow: React.RefObject<TestCaseDetails | null> = useRef<TestCaseDetails | null>(null);
  const testFlowRequestSequence: React.RefObject<number> = useRef<number>(0);
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const bridgeReconnectAttempted: React.RefObject<boolean> = useRef<boolean>(false);
  useEffect(function reconnectPersistedBridge(): void {
    const startupSession: PersistedVscodeBridgeSession | undefined = persistedBridgeSessionAtStartup.current;
    if (!projectsReady || !projectName || !startupSession || bridgeReconnectAttempted.current) return;
    bridgeReconnectAttempted.current = true;
    void connectBridge(startupSession.endpoint, startupSession.sessionId);
  }, [projectName, projectsReady]);
  useEffect(function loadProjectInventory(): EffectCleanupT {
    const controller: AbortController = new AbortController();
    loadProjectNames(controller.signal).then(function applyProjectNames(names: string[]): void {
      if (controller.signal.aborted) return;
      const sortedNames: string[] = Array.from(new Set(names)).sort((left: string, right: string) => left.localeCompare(right));
      const savedProjectName: string | undefined = loadSavedProjectName();
      const initialProjectName: string = chooseInitialProjectName(savedProjectName, sortedNames);
      setProjects(sortedNames);
      setProjectName(initialProjectName);
      setProjectsReady(true);
    }).catch(function reportProjectNamesFailure(error: unknown): void {
      console.error('Project names request failed', error);
      if (!controller.signal.aborted) {
        setProjects([]);
        setProjectName('');
        setProjectsReady(true);
      }
    });
    return function cancelProjectInventoryRequest(): void { controller.abort(); };
  }, []);
  useEffect(function loadSelectedProjectClasses(): EffectCleanupT | void {
    if (!projectsReady || !projectName) return;
    const controller: AbortController = new AbortController();
    // TEMPORARY COMPONENT FILTER FEATURE: Reload only the selected component so Model.current excludes every other component.
    setState({ status: 'loading' });
    loadClassDetails(controller.signal, projectName, componentName).then(function initializeProjectModel(inventory: ClassInventory): void {
      const details: ClassDetailsT[] = inventory.classes;
      Model.current = new ClassWorkspaceModel();
      Model.current.initClasses(details);
      const graphDetails: ClassDetailsT[] = details.filter((item: ClassDetailsT) : unknown => item.state !== 'alias');
      if (graphDetails.length === 0) {
        // UNTRUST-ALLOW-NULLISH: An empty project inventory intentionally has no Diagram value, distinguishing its blank canvas from a graph projection while retaining the loaded-state object shape.
        setState({ status: 'ready', text: '', diagram: undefined });
        return;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
      }
      // UNTRUST-ALLOW-NULLISH: The server can return an empty inventory, and Array.at returns undefined in that case; a non-empty inventory deliberately opens its first class without assuming a ClassDiagram declaration exists.
      const sourceClass: ClassDetailsT | undefined = graphDetails.at(0);
      const initial: Diagram | undefined = classDetailsToDiagramSet(graphDetails, inventory.memberChanges);
      if (!sourceClass || !initial) { setState({ status: 'error' }); return; }
      const text: string = Model.decompile(sourceClass);
      setState({ status: 'ready', text, diagram: initial });
    }).catch(function reportClassDetailsFailure(error: unknown): void { console.error('Class details request failed', error); if (!controller.signal.aborted) setState({ status: 'error' }); });
    return function cancelClassDetailsRequest(): void { controller.abort(); };
  }, [projectName, projectsReady, componentName]);
  // TEMPORARY COMPONENT FILTER FEATURE: Always offer '*' and the empty top-level component in addition to names returned by this project's API.
  useEffect(function loadProjectComponentNames(): EffectCleanupT | void {
    if (!projectsReady || !projectName) {
      setComponentNames(['*', '']);
      return;
    }
    const controller: AbortController = new AbortController();
    loadComponentNames(controller.signal, projectName).then(function applyComponentNames(names: string[]): void {
      if (controller.signal.aborted) return;
      const actualNames: string[] = Array.from(new Set(names)).filter((name: string) : unknown => name !== '*' && name !== '').sort((left: string, right: string) => left.localeCompare(right));
      setComponentNames(['*', '', ...actualNames]);
    }).catch(function reportComponentNamesFailure(error: unknown): void {
      console.error('Component names request failed', error);
      if (!controller.signal.aborted) setComponentNames(['*', '']);
    });
    return function cancelComponentNamesRequest(): void { controller.abort(); };
  }, [projectName, projectsReady]);
  useEffect(function closeBridgeOnAppUnmount(): EffectCleanupT {
    return function cleanupBridgeConnection(): void {
      if (bridgeDisconnectSubscription.current) bridgeDisconnectSubscription.current();
      // UNTRUST-ALLOW-NULLISH: Unmount cleanup clears the optional disconnect callback after invoking it, so later renders cannot treat the stale subscription as active.
      bridgeDisconnectSubscription.current = null;
      if (bridgeClient.current) void bridgeClient.current.close();
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
      // UNTRUST-ALLOW-NULLISH: Clearing the optional client reference after closing prevents an unmounted component or later cleanup pass from treating the old bridge connection as active.
      bridgeClient.current = null;
    };
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  }, []);
  useEffect(function installBridgeWorkspaceTestHooks(): EffectCleanupT | void {
    if (!import.meta.env.DEV) return;
    const isConnectedHook = () : boolean => bridgeConnectionStatus === 'connected';
    const isConfiguredHook = () : boolean => bridgeConfigured;
    const lastFetchHook = () : number => workspaceTimestamp;
    const connectHook = async (connectionLink: string) : Promise<void> => connectBridge(connectionLink);
    const workspacesHook = () : readonly WorkspaceFolderT[] => bridgeWorkspaces;
    const setWorkspaceSelectionHook: (workspaceUris: readonly string[], aiSupportingUris: readonly string[]) => void = function setWorkspaceSelection(workspaceUris: readonly string[], aiSupportingUris: readonly string[]): void {
      const availableUris: Set<string> = new Set<string>();
      function collectUris(folders: readonly WorkspaceFolderT[]): void {
        for (const folder of folders) {
          availableUris.add(folder.uri);
          collectUris(folder.subfolders ?? []);
        }
      }
      collectUris(bridgeWorkspaces);
      setSelectedWorkspaceUris(workspaceUris.filter((uri: string) : unknown => availableUris.has(uri)));
      setSelectedAgentUris(aiSupportingUris.filter((uri: string) : unknown => availableUris.has(uri)));
    };
    if (window.__app) {
      window.__app.isVscodeBridgeConnected = isConnectedHook;
      window.__app.isVscodeBridgeConfigured = isConfiguredHook;
      window.__app.workspacesLastFetchTimestamp = lastFetchHook;
      window.__app.connectToVscodeBridge = connectHook;
      window.__app.getVscodeWorkspaces = workspacesHook;
      window.__app.setVscodeWorkspaceSelection = setWorkspaceSelectionHook;
    } else {
      window.__app = {
        isVscodeBridgeConnected: isConnectedHook,
        isVscodeBridgeConfigured: isConfiguredHook,
        workspacesLastFetchTimestamp: lastFetchHook,
        connectToVscodeBridge: connectHook,
        getVscodeWorkspaces: workspacesHook,
        setVscodeWorkspaceSelection: setWorkspaceSelectionHook,
      };
    }
    return function removeBridgeWorkspaceTestHooks(): void {
      if (!window.__app) return;
      delete window.__app.isVscodeBridgeConnected;
      delete window.__app.isVscodeBridgeConfigured;
      delete window.__app.workspacesLastFetchTimestamp;
      delete window.__app.connectToVscodeBridge;
      delete window.__app.getVscodeWorkspaces;
      delete window.__app.setVscodeWorkspaceSelection;
      if (Object.keys(window.__app).length === 0) delete window.__app;
    };
  });
  useEffect(function loadProjectTests(): EffectCleanupT | void {
    if (!projectsReady || !projectName) return;
    const controller: AbortController = new AbortController();
    loadTestsInventory(controller.signal, projectName).then(function applyProjectTests(tests: TestCaseDetails[]): void {
      if (!controller.signal.aborted) setTestsState({ status: 'ready', tests });
    }).catch(function reportProjectTestsFailure(error: unknown): void { console.error('Tests inventory request failed', error); if (!controller.signal.aborted) setTestsState({ status: 'error' }); });
    return function cancelProjectTestsRequest(): void { controller.abort(); };
  }, [projectName, projectsReady]);
  useEffect(function invalidateFlowWhenWorkspaceChanges(): void {
    if (testFlowState.status !== 'loading' && testFlowState.status !== 'ready' && testFlowState.status !== 'error') return;
    testFlowRequestSequence.current += 1;
    setTestFlowState({
      status: 'unavailable',
      identity: testFlowState.identity,
      reason: 'Workspace selection changed. Select the test again to load its flow.',
    });
  }, [selectedAgentUris, selectedWorkspaceUris]);
  useEffect(() => saveVscodeWorkspaceSelection(selectedWorkspaceUris), [selectedWorkspaceUris]);
  useEffect(function submitPendingTestFlowWhenBridgeConnects(): void {
    if (projectsReady && projectName) saveSelectedProjectName(projectName);
  }, [projectName, projectsReady]);
  function changeProject(nextProjectName: string): void {
    testFlowRequestSequence.current += 1;
    setTestFlowState({ status: 'idle' });
    setState({ status: 'loading' });
    setTestsState({ status: 'loading' });
    // TEMPORARY COMPONENT FILTER FEATURE: Changing projects begins with the complete component inventory.
    setComponentName('*');
    setProjectName(nextProjectName);
  }
  async function loadSelectedTestFlow(test: TestCaseDetails): Promise<void> {
    const identity: string = `${test.group}.${test.name}`;
    console.info('Selected test flow request path entered.', {
      identity,
      projectName,
      hasFlowFile: test.flowFile !== undefined,
      bridgeConnected: bridgeConnectionStatus === 'connected',
      selectedWorkspaceCount: selectedWorkspaceUris.length,
      selectedAiWorkspaceCount: selectedAgentUris.length,
    });
    const requestSequence: number = testFlowRequestSequence.current + 1;
    testFlowRequestSequence.current = requestSequence;
    if (!test.flowFile) {
      console.warn('No VS Code bridge request sent for selected test.', { identity, reason: 'missing-flow-file-metadata' });
      setTestFlowState({
        status: 'unavailable',
        identity,
        reason: 'No generated flow file is listed for this test.',
      });
      return;
    }
    // UNTRUST-ALLOW-NULLISH: Bridge requests are unavailable before connection and after disconnect; the guard below reports that state without calling a stale client.
    const client: VscodeBridgeConnection['client'] | null = bridgeClient.current;
    if (!client || bridgeConnectionStatus !== 'connected') {
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
      console.warn('No VS Code bridge request sent for selected test.', { identity, reason: 'bridge-not-connected' });
      pendingTestFlow.current = test;
      setTestFlowState({
        status: 'unavailable',
        identity,
        reason: 'Connect to the VS Code bridge and select the workspace containing this test flow.',
      });
      openProjectSettings();
      return;
    }
    setTestFlowState({ status: 'loading', identity });
    try {
      const options: ReturnType<typeof buildChatPromptOptions> = buildChatPromptOptions(bridgeWorkspaces, selectedWorkspaceUris, selectedAgentUris, projectName);
      console.info('Requesting generated test flow from VS Code bridge.', {
        identity,
        projectName,
        workspaceFolder: test.flowFile.workspaceFolder,
        filepath: test.flowFile.path,
        cwd: options.cwd,
        workFolders: options.workFolders,
      });
      const flow: TestFlow = await client.getTestFlow(projectName, [options.cwd, ...options.workFolders], test.flowFile.workspaceFolder, test.flowFile.path, test.group, test.name);
      if (testFlowRequestSequence.current === requestSequence) {
        console.info('Generated test flow received from VS Code bridge.', { identity, callCount: flow.calls.length });
        setTestFlowState({ status: 'ready', identity, flow });
      }
    } catch (error: unknown) {
      console.error('Generated test flow request failed.', { identity, error });
      if (testFlowRequestSequence.current === requestSequence) setTestFlowState({
        status: 'error',
        identity,
        reason: error instanceof Error ? error.message : 'Could not retrieve the generated test flow.',
      });
    }
  }
  useEffect(function resumePendingTestFlowAfterBridgeConnect(): void {
    if (bridgeConnectionStatus !== 'connected' || !pendingTestFlow.current) return;
    const test: TestCaseDetails = pendingTestFlow.current;
    // UNTRUST-ALLOW-NULLISH: Clearing the pending test after dispatch prevents later reconnect events from submitting the same selected test flow request twice.
    pendingTestFlow.current = null;
    void loadSelectedTestFlow(test);
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  }, [bridgeConnectionStatus, bridgeWorkspaces]);
  function promptForProjectName(): void {
    setNewProjectDialog('open');
  }
  function openProjectSettings(): void {
    setBridgeInput('');
    setBridgeError('');
    setProjectSettingsDialog('open');
    if (bridgeSession && bridgeConnectionStatus !== 'connected' && bridgeRequestStatus !== 'connecting') {
      void connectBridge(bridgeSession.endpoint, bridgeSession.sessionId);
    }
  }
  async function connectBridge(connectionLink: string, sessionId?: string): Promise<void> {
    setBridgeRequestStatus('connecting');
    if (!bridgeConfigured) setBridgeConnectionStatus('disconnected');
    setBridgeError('');
    try {
      const scannedFolderPathsController: AbortController = new AbortController();
      const scannedFolderPaths: string[] = await loadScannedFolderPaths(scannedFolderPathsController.signal, projectName);
      const connection: VscodeBridgeConnection = await connectToVscodeBridge(connectionLink.trim(), projectName, scannedFolderPaths, sessionId);
      if (bridgeDisconnectSubscription.current) bridgeDisconnectSubscription.current();
      // UNTRUST-ALLOW-NULLISH: Replace the prior optional subscription before attaching the new client's disconnect callback, preventing stale cleanup from being invoked later.
      bridgeDisconnectSubscription.current = null;
      if (bridgeClient.current) void bridgeClient.current.close();
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
      bridgeClient.current = connection.client;
      bridgeDisconnectSubscription.current = connection.client.onDisconnect(function handleBridgeDisconnect(): void {
        if (bridgeClient.current === connection.client) {
          // UNTRUST-ALLOW-NULLISH: The client reports disconnect, so clear its reference before updating state and prevent actions from using a stale connection.
          bridgeClient.current = null;
          if (bridgeDisconnectSubscription.current) bridgeDisconnectSubscription.current();
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
          // UNTRUST-ALLOW-NULLISH: The disconnect callback is one-shot for this client; clearing it prevents a later cleanup from treating the completed subscription as active.
          bridgeDisconnectSubscription.current = null;
          setBridgeConnectionStatus('disconnected');
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
        }
      });
      setBridgeInput(connectionLink.trim());
      setBridgeSession(connection.session);
      savePersistedVscodeBridgeSession(connection.session);
      setBridgeConfigured(true);
      setBridgeConnectionStatus('connected');
      const scannedWorkspaces: readonly WorkspaceFolderT[] = foldersScannedForProject(connection.workspaces, scannedFolderPaths);
      setBridgeWorkspaces(scannedWorkspaces);
      const availableWorkspaceUrisList: readonly string[] = workspaceFolderUris(scannedWorkspaces);
      const availableWorkspaceUris: ReadonlySet<string> = new Set<string>(availableWorkspaceUrisList);
      setSelectedWorkspaceUris(function retainAvailableWorkspaceSelections(current: readonly string[]): readonly string[] {
        if (availableWorkspaceUrisList.length === 1 && availableWorkspaceUrisList[0]) return [availableWorkspaceUrisList[0]];
        const stillAvailable: string[] = current.filter((uri: string) : unknown => availableWorkspaceUris.has(uri));
        return stillAvailable;
      });
      setSelectedAgentUris(function retainAvailableAgentWorkspaceSelections(current: readonly string[]): readonly string[] { return current.filter((uri: string) : unknown => availableWorkspaceUris.has(uri)); });
      setWorkspaceTimestamp(Date.now());
    } catch (error: unknown) {
      console.warn('VS Code bridge connection failed.', error);
      setBridgeError(bridgeConnectionFailureMessage(error));
      if (sessionId) {
        clearPersistedVscodeBridgeSession();
        // UNTRUST-ALLOW-NULLISH: A rejected reconnect invalidates the persisted session; clearing this state returns the settings dialog to manual bridge pairing with no stale endpoint.
        setBridgeSession(undefined);
        setBridgeConfigured(false);
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
      }
      setBridgeConnectionStatus('disconnected');
      if (sessionId || !bridgeConfigured) {
        setBridgeWorkspaces([]);
        setWorkspaceTimestamp(0);
      }
    } finally {
      setBridgeRequestStatus('idle');
    }
  }
  async function createNewProject(name: string): Promise<void> {
    await createProjectRequest(name);
    const projectNamesController: AbortController = new AbortController();
    const projectNames: string[] = await loadProjectNames(projectNamesController.signal);
    setProjects(Array.from(new Set(projectNames)).sort((left: string, right: string) => left.localeCompare(right)));
    setNewProjectDialog('closed');
    changeProject(name);
  }
  function toggleWorkspaceSelection(uri: string): void {
    const selected: boolean = selectedWorkspaceUris.includes(uri);
    setWorkspaceSubtreeSelected(uri, !selected);
  }
  function setWorkspaceSubtreeSelected(uri: string, selected: boolean): void {
    const workspace: WorkspaceFolderT | undefined = findWorkspaceFolder(bridgeWorkspaces, uri);
    if (!workspace) return;
    const subtreeUris: ReadonlySet<string> = new Set<string>(workspaceFolderUris([workspace]));
    setSelectedWorkspaceUris(function updateSelectedWorkspaceSubtree(current: readonly string[]): readonly string[] {
      if (selected) return [...new Set<string>([...current, ...subtreeUris])];
      const remaining: string[] = current.filter((selectedUri: string) : unknown => !subtreeUris.has(selectedUri));
      return remaining;
    });
    if (selected) setSelectedAgentUris((current: readonly string[]) => current.filter((selectedUri: string) : unknown => !subtreeUris.has(selectedUri)));
  }
  function cycleWorkspaceSelection(uri: string): void {
    const workspace: WorkspaceFolderT | undefined = findWorkspaceFolder(bridgeWorkspaces, uri);
    if (!workspace) return;
    const mode: WorkspaceSelectionModeT = workspaceSelectionMode(workspace, selectedWorkspaceUris, selectedAgentUris);
    if (mode === 'none') {
      if (workspace.configuredAgents.length > 0) {
        setSelectedAgentUris((current: readonly string[]) => current.includes(uri) ? current : [...current, uri]);
      } else {
        setWorkspaceSubtreeSelected(uri, true);
      }
      return;
    }
    if (mode === 'agent') {
      setWorkspaceSubtreeSelected(uri, true);
      return;
    }
    setWorkspaceSubtreeSelected(uri, false);
  }
  async function sendChatPrompt(prompt: string): Promise<string> {
    // UNTRUST-ALLOW-NULLISH: The bridge client is intentionally absent while disconnected; the following guard converts that transient UI state into a stable user-facing error.
    const client: VscodeBridgeConnection['client'] | null = bridgeClient.current;
    if (!client || bridgeConnectionStatus !== 'connected') logAndThrow(new Error('Connect to the VS Code bridge before sending a prompt.'));
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    // UNTRUST-ALLOW-UNLOGGED-THROW: Rejections from the bridge are caught and logged by ChatPanel.sendPrompt, which presents the same failure to the user.
    const options: ReturnType<typeof buildChatPromptOptions> = buildChatPromptOptions(bridgeWorkspaces, selectedWorkspaceUris, selectedAgentUris, projectName);
    return client.promptAi(prompt, {
      cwd: options.cwd,
      workFolders: options.workFolders,
      projectName: options.projectName,
      relatedFile: askAboutContext.relatedFile,
      relatedClass: askAboutContext.relatedClass,
      relatedMember: askAboutContext.relatedMember,
    });
  }
  async function getActualCodeForClass(className: string, sourceFile: string): Promise<string> {
    // UNTRUST-ALLOW-NULLISH: Raw source retrieval is delegated to the existing VS Code Bridge API and is unavailable until the user has paired a live bridge client.
    const client: VscodeBridgeConnection['client'] | null = bridgeClient.current;
    if (!client || bridgeConnectionStatus !== 'connected') logAndThrow(new Error('Connect to the VS Code bridge to retrieve source code.'));
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    const options: ReturnType<typeof buildChatPromptOptions> = buildChatPromptOptions(bridgeWorkspaces, selectedWorkspaceUris, selectedAgentUris, projectName);
    const roots: readonly string[] = [options.cwd, ...options.workFolders];
    const code: GetCodeResultT = await client.getCode(projectName, roots, sourceFile, className);
    return typeof code === 'string' ? code : code.join('\n\n');
  }
  function openAskAbout(className: string, memberName: string): void {
    setAskAboutContext({
      relatedFile: '',
      relatedClass: className,
      relatedMember: memberName });
    setAskAboutHeader(memberName ? <>Ask about <em>{memberName}</em> in <em>{className}</em></> : <>Ask about <em>{className}</em></>);
    setChatState('open');
  }
  function closeChatPanel(): void {
    setChatState('closed');
    setAskAboutHeader('');
    setAskAboutContext(EMPTY_RELATED_PROMPT_CONTEXT);
  }
  function toggleChatPanel(): void {
    if (chatState === 'open') {
      closeChatPanel();
      return;
    }
    setChatState('open');
  }
  function renderModeContent(): React.ReactNode {
    if (mode === 'classes') {
      if (state.status === 'loading') return <section className="mode-message" role="status">Loading class details...</section>;
      if (state.status === 'error') return <section className="mode-message" role="alert">Could not load class details. Check that the server is running and reload.</section>;
      // TEMPORARY COMPONENT FILTER FEATURE: The component key discards the previous canvas and starts a fresh graph layout.
      return <Workspace key={`${projectName}:${componentName}`} initialText={state.text} initial={state.diagram} componentFilterActive={componentName !== '*'} bridgeConnectionStatus={bridgeConnectionStatus} onConnect={openProjectSettings} onAskAbout={openAskAbout} onGetActualCode={getActualCodeForClass} />;
    }
    if (mode === 'tests') {
      if (testsState.status === 'loading') return <section className="mode-message" role="status">Loading tests inventory...</section>;
      if (testsState.status === 'error') return <section className="mode-message" role="alert">Could not load tests inventory. Check that the server is running and reload.</section>;
      return <TestsWorkspace key={projectName} tests={testsState.tests} flowState={testFlowState} onSelectTest={(test: TestCaseDetails): void => { void loadSelectedTestFlow(test); }} onConnect={openProjectSettings} />;
    }
    return <SemanticsWorkspace />;
  }
  return <main>
    {/* TEMPORARY COMPONENT FILTER FEATURE: The component selector and its backing state are grouped for later removal. */}
    <Topbar
      mode={mode}
      onModeChange={setMode}
      showProjectSettings={'open'}
      chatState={chatState}
      onChatToggle={toggleChatPanel}
      projectName={projectName}
      projects={projects}
      onProjectChange={changeProject}
      componentName={componentName}
      componentNames={componentNames}
      onComponentChange={setComponentName}
      onNewProject={promptForProjectName}
      onProjectSettings={openProjectSettings}
    />
    {renderModeContent()}
    {chatState === 'open' ? <ChatPanel onClose={closeChatPanel} bridgeConnectionStatus={bridgeConnectionStatus} onConnect={openProjectSettings} onSend={sendChatPrompt} askAboutHeader={askAboutHeader} /> : ""}
    {newProjectDialog === 'open' ? <NewProjectDialog onCancel={() => setNewProjectDialog('closed')} onCreate={createNewProject} /> : ''}
    {projectSettingsDialog === 'open' ? <VscodeBridgeSettingsDialog
      connectionStatus={bridgeConnectionStatus}
      requestStatus={bridgeRequestStatus}
      connectionUrl={bridgeInput}
      workspaces={bridgeWorkspaces}
      selectedWorkspaceUris={selectedWorkspaceUris}
      selectedAgentUris={selectedAgentUris}
      errorMessage={bridgeError}
      onCancel={() => setProjectSettingsDialog('closed')}
      onConnectionUrlChange={setBridgeInput}
      onWorkspaceToggle={toggleWorkspaceSelection}
      onWorkspaceCycle={cycleWorkspaceSelection}
      onConnect={() => { void connectBridge(bridgeInput); }}
    /> : ''}
  </main>;
}
