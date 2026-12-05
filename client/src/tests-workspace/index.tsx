import { useState, type ReactElement } from 'react';
import type { ArchitecturalModule } from '../architecture/index';
import type { TestCaseDetails } from '../tests-inventory/index';
import type { TestFlow } from '../bridge-protocol/index';

export type TestFlowLoadStateT =
  | { readonly status: 'idle' }
  | { readonly status: 'loading'; readonly identity: string; }
  | {
      readonly status: 'ready';
      readonly identity: string;
      readonly flow: TestFlow;
    }
  | {
      readonly status: 'unavailable';
      readonly identity: string;
      readonly reason: string;
    }
  | {
      readonly status: 'error';
      readonly identity: string;
      readonly reason: string;
    };
import { SequenceDiagram } from '../sequence-diagram/index';

export declare abstract class TestsWorkspaceModule extends ArchitecturalModule {}

interface TestsWorkspaceProps {
  readonly tests: readonly TestCaseDetails[];
  readonly flowState: TestFlowLoadStateT;
  readonly onSelectTest: (test: TestCaseDetails) => void;
  readonly onConnect: () => void;
}

interface TestGroupViewProps {
  readonly groupName: string;
  readonly tests: readonly TestCaseDetails[];
  readonly selectedIdentity: string;
  readonly onSelectTest: (test: TestCaseDetails) => void;
}

interface TestCaseViewProps {
  readonly test: TestCaseDetails;
  readonly selectionState: 'selected' | 'not-selected';
  readonly onSelectTest: (test: TestCaseDetails) => void;
}

type SelectedTestStateT = { status: 'unselected' } | { status: 'selected'; test: TestCaseDetails };

function TestCaseView({ test, selectionState, onSelectTest }: TestCaseViewProps): ReactElement {
  function selectTest(): void { onSelectTest(test); }
  return <li className="test-case">
    <button type="button" aria-pressed={selectionState === 'selected'} onClick={selectTest}>
      <span>{test.name}</span>
      <small>{test.description}</small>
    </button>
  </li>;
}

function TestGroupView({ groupName, tests, selectedIdentity, onSelectTest }: TestGroupViewProps): ReactElement {
  const testViews: ReactElement[] = [];
  for (const test of tests) {
    const identity: string = `${test.group}.${test.name}`;
    testViews.push(<TestCaseView
      key={identity}
      test={test}
      selectionState={selectedIdentity === identity ? 'selected' : 'not-selected'}
      onSelectTest={onSelectTest}
    />);
  }
  return <li className="test-group">
    <span className="tree-group-label">{groupName}</span>
    <ul>{testViews}</ul>
  </li>;
}

export function TestsWorkspace({ tests, flowState, onSelectTest, onConnect }: TestsWorkspaceProps) {
  const [selectedTest, setSelectedTest]: [SelectedTestStateT, React.Dispatch<React.SetStateAction<SelectedTestStateT>>] = useState<SelectedTestStateT>({ status: 'unselected' });
  const byGroup: Map<string, TestCaseDetails[]> = new Map<string, TestCaseDetails[]>();
  for (const test of tests) {
    const group: TestCaseDetails[] = byGroup.get(test.group) ?? [];
    group.push(test);
    byGroup.set(test.group, group);
  }
  const selectedIdentity: string = selectedTest.status === 'selected'
    ? `${selectedTest.test.group}.${selectedTest.test.name}`
    : '';
  const flowStateIdentity: string = flowState.status === 'idle' ? '' : flowState.identity;
  function renderSelectedFlow(): React.ReactNode {
    if (flowState.status === 'ready' && flowState.identity === selectedIdentity) return <SequenceDiagram flow={flowState.flow} identity={selectedIdentity} />;
    if (selectedTest.status === 'unselected') return <div className="tests-placeholder" role="status">Select a test to view its sequence diagram.</div>;
    if (flowStateIdentity !== selectedIdentity) return <div className="tests-placeholder" role="status">Loading generated test flow…</div>;
    if (flowState.status === 'unavailable') {
      const needsBridgeConnection: boolean = flowState.reason === 'Connect to the VS Code bridge and select the workspace containing this test flow.';
      return <div className="tests-placeholder" role="status"><span>{flowState.reason}</span>{needsBridgeConnection && <button type="button" onClick={onConnect}>Enter VS Code bridge link</button>}</div>;
    }
    if (flowState.status === 'error') return <div className="tests-placeholder" role="alert">{flowState.reason}</div>;
    return <div className="tests-placeholder" role="status">Loading generated test flow…</div>;
  }
  const groupViews: ReactElement[] = [];
  for (const [groupName, groupTests] of byGroup.entries()) {
    groupViews.push(<TestGroupView
      key={groupName}
      groupName={groupName}
      tests={groupTests}
      selectedIdentity={selectedIdentity}
      onSelectTest={selectTestFromTree}
    />);
  }
  function selectTestFromTree(test: TestCaseDetails): void {
    setSelectedTest({ status: 'selected', test });
    onSelectTest(test);
  }
  return <section className="workspace">
    <section className="pane tests-pane">
      <div className="pane-heading">
        <div><span className="eyebrow">INVENTORY</span><h1>Tests</h1></div>
        <span className="file-badge">{tests.length} CASES</span>
      </div>
      <p className="hint">Tests discovered from the project server source.</p>
      <nav className="tests-tree" aria-label="Tests inventory">
        <ul className="tests-tree-root">
          {groupViews}
        </ul>
      </nav>
    </section>
    <section className="pane graph-pane tests-preview">
      <div className="pane-heading"><h2>{selectedIdentity || 'Test flow'}</h2></div>
      {renderSelectedFlow()}
    </section>
  </section>;
}
