import type { ReactElement } from 'react';
import type { ArchitecturalModule } from '../architecture/index';
import type { TestFlow } from '../bridge-protocol/index';
import { buildSequenceDiagram, type TestSequenceDiagram, type TestSequenceMessage } from '../test-sequence/index';

export declare abstract class SequenceDiagramModule extends ArchitecturalModule {}

type SequenceMessageDirectionT = 'left' | 'right';

interface SequenceDiagramProps {
  readonly flow: TestFlow;
  readonly identity: string;
}

function sequenceMessageText(message: TestSequenceMessage): string {
  if (message.kind === 'assertion') return `Assertion: ${message.label}`;
  if (message.kind === 'resume') return `Flow resumes with participants: ${(message.participants ?? []).join(', ')}`;
  if (message.kind === 'return') return `${message.from} returns to ${message.to}: ${message.label}`;
  let recursiveSuffix: string = '';
  if (message.kind === 'recursive') recursiveSuffix = ' (recursive call)';
  return `${message.from} calls ${message.to}: ${message.label}${recursiveSuffix}`;
}

export function SequenceDiagram({ flow, identity }: SequenceDiagramProps): ReactElement {
  const diagram: TestSequenceDiagram = buildSequenceDiagram(flow);
  if (diagram.messages.length === 0) return <div className="tests-placeholder" role="status">No calls were recorded for this test.</div>;
  const participantIndexes: Map<string, number> = new Map<string, number>(diagram.participants.map((participant: string, index: number) : [string, number] => [participant, index]));
  const gridStyle: React.CSSProperties = {
    gridTemplateColumns: `repeat(${diagram.participants.length}, minmax(160px, 1fr))`,
    gridTemplateRows: `auto repeat(${diagram.messages.length}, auto)`,
  };
  const participantElements: ReactElement[] = [];
  const lifelineElements: ReactElement[] = [];
  const accessibleParticipantElements: ReactElement[] = [];
  for (const [index, participant] of diagram.participants.entries()) {
    participantElements.push(<div className="test-sequence-participant" role="listitem" data-participant={participant} key={participant} style={{ gridColumn: index + 1, gridRow: 1 }}>
      <strong>{participant}</strong>
    </div>);
    lifelineElements.push(<span
      aria-hidden="true"
      className="test-sequence-lifeline"
      data-participant={participant}
      key={`lifeline:${participant}`}
      style={{
        gridColumn: index + 1,
        gridRow: `2 / ${diagram.messages.length + 2}`,
      }}
    />);
    accessibleParticipantElements.push(<li key={`accessible:${participant}`}>{participant}</li>);
  }
  const messageElements: ReactElement[] = [];
  const accessibleMessageElements: ReactElement[] = [];
  for (const [index, message] of diagram.messages.entries()) {
    if (message.kind === 'assertion') {
      messageElements.push(<div
        className="sequence-assertion-box"
        data-kind="assertion"
        key={`assertion:${index}`}
        style={{ gridColumn: '1 / -1', gridRow: index + 2 }}
      >{message.label}</div>);
      accessibleMessageElements.push(<li key={`accessible:assertion:${index}`}>{sequenceMessageText(message)}</li>);
      continue;
    }
    if (message.kind === 'resume') {
      for (const participant of message.participants ?? []) {
        const participantIndex: number = participantIndexes.get(participant) ?? 0;
        messageElements.push(<strong
          aria-hidden="true"
          className="sequence-resume-participant"
          data-participant={participant}
          key={`resume:${index}:${participant}`}
          style={{ gridColumn: participantIndex + 1, gridRow: index + 2 }}
        >{participant}</strong>);
      }
      accessibleMessageElements.push(<li key={`accessible:resume:${index}`}>{sequenceMessageText(message)}</li>);
      continue;
    }
    const fromIndex: number = participantIndexes.get(message.from) ?? 0;
    const toIndex: number = participantIndexes.get(message.to) ?? 0;
    const isSelfCall: boolean = fromIndex === toIndex;
    const direction: SequenceMessageDirectionT = fromIndex <= toIndex ? 'right' : 'left';
    const startColumn: number = Math.min(fromIndex, toIndex) + 1;
    const endColumn: number = Math.max(fromIndex, toIndex) + 2;
    const span: number = Math.abs(toIndex - fromIndex) + 1;
    const messageStyle: React.CSSProperties & { readonly '--sequence-column-inset': string } = {
      gridColumn: `${startColumn} / ${endColumn}`,
      gridRow: index + 2,
      '--sequence-column-inset': `${String(50 / span)}%`,
    };
    messageElements.push(<div
      className={`sequence-message${isSelfCall ? ' self-call' : ''}`}
      data-from={message.from}
      data-to={message.to}
      data-kind={message.kind}
      key={`${index}:${message.from}:${message.to}`}
      style={messageStyle}
    >
      <span aria-hidden="true" className={`sequence-message-arrow ${direction}${message.kind === 'recursive' ? ' recursive' : ''}${message.kind === 'return' ? ' return' : ''}`} />
      <strong className="sequence-message-label">{message.label}</strong>
    </div>);
    accessibleMessageElements.push(<li key={`accessible:${index}:${message.from}:${message.to}`}>
      {sequenceMessageText(message)}
    </li>);
  }
  return <figure className="test-sequence-diagram" aria-label={`Sequence diagram for ${identity}`}>
    <div className="test-sequence-grid" style={gridStyle} aria-hidden="true">
      {participantElements}
      {lifelineElements}
      {messageElements}
    </div>
    <div className="visually-hidden">
      <ul aria-label="Participants">
        {accessibleParticipantElements}
      </ul>
      <ol aria-label="Call sequence">
        {accessibleMessageElements}
      </ol>
    </div>
  </figure>;
}
