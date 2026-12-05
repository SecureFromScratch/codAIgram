import { useState, type ReactElement } from 'react';
import type { ArchitecturalModule } from '../architecture/index';
import type { BridgeConnectionStatusT } from '../ui-state/index';

export declare abstract class ChatPanelModule extends ArchitecturalModule {}

interface ChatMessage {
  readonly role: 'user' | 'assistant';
  readonly text: string;
}

type ChatMessageT = ChatMessage;

interface ChatPanelProps {
  readonly onClose: () => void;
  readonly bridgeConnectionStatus: BridgeConnectionStatusT;
  readonly onConnect: () => void;
  readonly onSend: (prompt: string) => Promise<string>;
  readonly askAboutHeader: React.ReactNode | undefined;
}

export function ChatPanel({ onClose, bridgeConnectionStatus, onConnect, onSend, askAboutHeader }: ChatPanelProps) {
  const [draft, setDraft]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  const [messages, setMessages]: [readonly ChatMessageT[], React.Dispatch<React.SetStateAction<readonly ChatMessageT[]>>] = useState<readonly ChatMessageT[]>([]);
  const [sending, setSending]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = useState<boolean>(false);
  const [sendError, setSendError]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');

  async function sendPrompt(): Promise<void> {
    const prompt: string = draft.trim();
    if (bridgeConnectionStatus !== 'connected' || prompt.length === 0 || sending) return;
    setMessages((current: readonly ChatMessageT[]) => [...current, { role: 'user', text: prompt }]);
    setDraft('');
    setSendError('');
    setSending(true);
    try {
      const response: string = await onSend(prompt);
      setMessages((current: readonly ChatMessageT[]) => [...current, { role: 'assistant', text: response }]);
    } catch (error: unknown) {
      console.error(`[${new Date().toISOString()}] Chat prompt failed through the VS Code bridge.`, error);
      setSendError(error instanceof Error ? error.message : 'The VS Code bridge could not answer the prompt.');
    } finally {
      setSending(false);
    }
  }

  return (
    <aside className="chat-panel" aria-label="Chat panel">
      <div className="chat-panel-heading">
        <h2>{askAboutHeader ?? 'Chat'}</h2>
        <button type="button" aria-label="Close chat panel" onClick={onClose}>x</button>
      </div>
      <div className="chat-transcript" role="log" aria-live="polite">
        <p>Ask a question about the current diagram.</p>
        {messages.map((message: ChatMessageT, index: number) : ReactElement => <p key={`${message.role}-${index}`} data-chat-role={message.role}>{message.text}</p>)}
        {sendError ? <p role="alert">{sendError}</p> : ''}
      </div>
      <div className="chat-composer">
        <label className="visually-hidden" htmlFor="chat-message">Message</label>
        <textarea id="chat-message" aria-label="Message" placeholder="Write a message..." value={draft} onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => setDraft(event.currentTarget.value)} />
        <button type="button" disabled={bridgeConnectionStatus !== 'connected' || draft.trim().length === 0 || sending} onClick={() => { void sendPrompt(); }}>Send</button>
      </div>
      {bridgeConnectionStatus !== 'connected' ? <p className="chat-connect-required"><span>You must connect to vscode first</span> <button type="button" onClick={onConnect}>Connect</button></p> : ''}
    </aside>
  );
}
