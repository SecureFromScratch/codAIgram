import { expect, test } from 'vitest';
import type { WorkspaceFolderT } from '@codaigram/bridge-protocol/client';
import { buildChatPromptOptions } from '../src/chat-workspace/index';
import type { TestCaseMetadataT } from './test-case-metadata';

const WORKSPACES: readonly WorkspaceFolderT[] = [
  {
    name: 'one',
    uri: 'file:///C:/work/one',
    index: 0,
    configuredAgents: ['codex'],
  },
  {
    name: 'two',
    uri: 'file:///C:/work/two',
    index: 1,
    configuredAgents: ['codex'],
  },
  {
    name: 'three',
    uri: 'file:///C:/work/three',
    index: 2,
    configuredAgents: [],
  },
];
const FIRST_WORKSPACE_URI: string = 'file:///C:/work/one';
const SECOND_WORKSPACE_URI: string = 'file:///C:/work/two';
const THIRD_WORKSPACE_URI: string = 'file:///C:/work/three';
type ChatPromptOptionsT = ReturnType<typeof buildChatPromptOptions>;
type ChatPromptDefaultsT = Pick<ChatPromptOptionsT, 'projectName' | 'relatedFile' | 'relatedClass' | 'relatedMember'>;

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'sends the selected AI folder as cwd and all selected folders as work folders',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/23 09:35', text: 'When calling the bridge prompt method, send cwd and workFolders. Prefer the sole selected AI-supporting folder as cwd; if multiple are selected use the first AI-supporting folder; if none are selected use the first selected folder, or the first available folder as fallback.' }],
  },
};

export function registerChatWorkspaceOptionsCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const promptDefaults: ChatPromptDefaultsT = {
      projectName: 'mock-project',
      relatedFile: '',
      relatedClass: '',
      relatedMember: '' };
    const actualWhenOtherFolderSupportsAi: ChatPromptOptionsT = buildChatPromptOptions(WORKSPACES, [THIRD_WORKSPACE_URI], [SECOND_WORKSPACE_URI], 'mock-project');
    const expectedWhenOtherFolderSupportsAi: ChatPromptOptionsT = {
      cwd: 'C:/work/two',
      workFolders: ['C:/work/three'],
      ...promptDefaults,
    };
    expect(actualWhenOtherFolderSupportsAi).toEqual(expectedWhenOtherFolderSupportsAi);
    const actualWhenTwoAiFoldersAreSelected: ChatPromptOptionsT = buildChatPromptOptions(WORKSPACES, [], [SECOND_WORKSPACE_URI, FIRST_WORKSPACE_URI], 'mock-project');
    const expectedWhenTwoAiFoldersAreSelected: ChatPromptOptionsT = {
      cwd: 'C:/work/one',
      workFolders: ['C:/work/two'],
      ...promptDefaults,
    };
    expect(actualWhenTwoAiFoldersAreSelected).toEqual(expectedWhenTwoAiFoldersAreSelected);
    const actualWhenAiSelectionIsEmpty: ChatPromptOptionsT = buildChatPromptOptions(WORKSPACES, [THIRD_WORKSPACE_URI, SECOND_WORKSPACE_URI], [], 'mock-project');
    const expectedWhenAiSelectionIsEmpty: ChatPromptOptionsT = {
      cwd: 'C:/work/two',
      workFolders: ['C:/work/three'],
      ...promptDefaults,
    };
    expect(actualWhenAiSelectionIsEmpty).toEqual(expectedWhenAiSelectionIsEmpty);
    const actualWhenNoFoldersAreSelected: ChatPromptOptionsT = buildChatPromptOptions(WORKSPACES, [], [], 'mock-project');
    const expectedWhenNoFoldersAreSelected: ChatPromptOptionsT = {
      cwd: 'C:/work/one',
      workFolders: ['C:/work/two', 'C:/work/three'],
      ...promptDefaults,
    };
    expect(actualWhenNoFoldersAreSelected).toEqual(expectedWhenNoFoldersAreSelected);
  });
}
