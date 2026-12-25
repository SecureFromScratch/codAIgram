import type { ArchitecturalModule } from '../architecture/index';

export declare abstract class BridgeProtocolModule extends ArchitecturalModule {}

export { createBridgeClient, createBridgeClientForSession } from '@codaigram/bridge-protocol/client';
export type { BridgeClient, GetCodeResultT, PromptOptions, WorkspaceFolderT } from '@codaigram/bridge-protocol/client';
export { isSafeTestFlowPath } from '@codaigram/bridge-protocol/test-flow';
export type { TestFlow, TestFlowCall, TestFlowCallReceiverT, TestFlowNodeT, TestFlowParameter, TestFlowParameterValueT, TestFlowProperty } from '@codaigram/bridge-protocol/test-flow';
