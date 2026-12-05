import type { ArchitecturalModule } from '../architecture/index';

export declare abstract class UiStateModule extends ArchitecturalModule {}

export type ChatPanelStateT = 'open' | 'closed';

export type ProjectSettingsDialogStatusT = 'open' | 'closed';

export type BridgeConnectionStatusT = 'connected' | 'disconnected';

export type ModeT = 'classes' | 'tests' | 'semantics';

export type ClassContextMenuT = { status: 'closed' } | {
  status: 'open';
  className: string;
  x: number;
  y: number;
  memberTooltip?: string;
  showActualCode?: 'shown' };

export type EffectCleanupT = () => void;

export type BridgeRequestStatusT = 'idle' | 'connecting';
