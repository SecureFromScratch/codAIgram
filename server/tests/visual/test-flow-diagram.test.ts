import { describe } from 'node:test';
import { registerVisualLifecycle } from './test-support.js';
import { registerSelectedFlowDiagramCase } from './cases/tests-inventory/renders-selected-flow.case.js';
import { registerEmptyTestFlowCase } from './cases/tests-inventory/empty-flow.case.js';
import { registerMissingTestFlowCase } from './cases/tests-inventory/missing-flow.case.js';
import { registerLateFlowResponseCase } from './cases/tests-inventory/late-flow-response.case.js';
import { registerRecursiveFlowCase } from './cases/tests-inventory/renders-recursive-flow.case.js';
import { registerLargeFlowScrollCase } from './cases/tests-inventory/large-flow-scroll.case.js';
import { registerNoFlowAfterSelectedFlowCase } from './cases/tests-inventory/no-flow-after-selected-flow.case.js';
import { registerWorkspaceChangeDuringFlowCase } from './cases/tests-inventory/workspace-change-during-flow.case.js';
import { registerProjectSwitchClearsFlowCase } from './cases/tests-inventory/project-switch-clears-flow.case.js';
import { registerScannerUploadedFlowCase } from './cases/tests-inventory/scanner-uploaded-flow.case.js';
import { registerKeyboardFlowSelectionCase } from './cases/tests-inventory/keyboard-flow-selection.case.js';
import { registerSelectedFlowCommunicationCase } from './cases/tests-inventory/selected-flow-communication.case.js';
import { registerFlowObjectLabelsCase } from './cases/tests-inventory/flow-object-labels.case.js';
import { registerFlowMessageLayoutCase } from './cases/tests-inventory/flow-message-layout.case.js';
import { registerFlowReturnMessageCase } from './cases/tests-inventory/flow-return-message.case.js';
import { registerFlowConnectRetriesSelectionCase } from './cases/tests-inventory/flow-connect-retries-selection.case.js';
import { registerFlowConnectRequiredActionCase } from './cases/tests-inventory/flow-connect-required-action.case.js';
import { registerFlowBridgeDialogEscapeCase } from './cases/tests-inventory/flow-bridge-dialog-escape.case.js';
import { registerFlowBridgeDialogEnterConnectCase } from './cases/tests-inventory/flow-bridge-dialog-enter-connect.case.js';

describe('selected test sequence diagram', registerSelectedFlowDiagramCases);

function registerSelectedFlowDiagramCases(): void {
  registerVisualLifecycle();
  registerSelectedFlowDiagramCase();
  registerEmptyTestFlowCase();
  registerMissingTestFlowCase();
  registerLateFlowResponseCase();
  registerRecursiveFlowCase();
  registerLargeFlowScrollCase();
  registerNoFlowAfterSelectedFlowCase();
  registerWorkspaceChangeDuringFlowCase();
  registerProjectSwitchClearsFlowCase();
  registerScannerUploadedFlowCase();
  registerKeyboardFlowSelectionCase();
  registerSelectedFlowCommunicationCase();
  registerFlowObjectLabelsCase();
  registerFlowMessageLayoutCase();
  registerFlowReturnMessageCase();
  registerFlowConnectRetriesSelectionCase();
  registerFlowConnectRequiredActionCase();
  registerFlowBridgeDialogEscapeCase();
  registerFlowBridgeDialogEnterConnectCase();
}
