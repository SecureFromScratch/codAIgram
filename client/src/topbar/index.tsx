import type { ReactElement } from 'react';
import type { ArchitecturalModule } from '../architecture/index';
import type { ModeT, ChatPanelStateT, ProjectSettingsDialogStatusT } from '../ui-state/index';
import { NEW_PROJECT_OPTION } from '../projects/index';

export declare abstract class TopbarModule extends ArchitecturalModule {}

interface TopbarProps {
  mode: ModeT;
  showProjectSettings: ProjectSettingsDialogStatusT;
  onModeChange: (mode: ModeT) => void;
  chatState: ChatPanelStateT;
  onChatToggle: () => void;
  projectName: string;
  projects: readonly string[];
  onProjectChange: (projectName: string) => void;
  // TEMPORARY COMPONENT FILTER FEATURE: These props exist only for the temporary graph component selector.
  componentName: string;
  componentNames: readonly string[];
  onComponentChange: (componentName: string) => void;
  onNewProject: () => void;
  onProjectSettings: () => void;
}

type TopbarPropsT = TopbarProps;

export function Topbar({ mode, showProjectSettings, onModeChange, chatState, onChatToggle, projectName, projects, onProjectChange, componentName, componentNames, onComponentChange, onNewProject, onProjectSettings }: TopbarPropsT) {
  return <header className="topbar">
    <div className="brand"><span className="mark">◇</span><strong>cod<span>AI</span>gram</strong></div>
    <div className="subtitle">Think in text. See the structure.</div>
    <nav className="mode-tabs" aria-label="Workspace mode">
      <button type="button" role="tab" aria-selected={mode === 'classes'} className={mode === 'classes' ? 'mode-tab selected' : 'mode-tab'} onClick={() => onModeChange('classes')}>Classes</button>
      <button type="button" role="tab" aria-selected={mode === 'tests'} className={mode === 'tests' ? 'mode-tab selected' : 'mode-tab'} onClick={() => onModeChange('tests')}>Tests</button>
      <button type="button" role="tab" aria-selected={mode === 'semantics'} className={mode === 'semantics' ? 'mode-tab selected' : 'mode-tab'} onClick={() => onModeChange('semantics')}>Semantics</button>
    </nav>
    <div className="badge">EARLY PREVIEW</div>
    <div className="project-switcher">
      <div className="project-selector-label">
        <select
          aria-label="Current project"
          className="project-selector"
          value={projects.length === 0 ? '' : projectName}
          onChange={(event: React.ChangeEvent<HTMLSelectElement>) => {
            if (event.currentTarget.value === NEW_PROJECT_OPTION) onNewProject();
            else onProjectChange(event.currentTarget.value);
          }}
        >
          {projects.map((name: string) : ReactElement => <option key={name} value={name}>{name}</option>)}
          <option value={NEW_PROJECT_OPTION}>New project</option>
        </select>
        {projects.length === 0 ? <span className="project-no-project-label">NO PROJECT</span> : ''}
        {showProjectSettings === 'open' ? <button type="button" className="project-settings-button" aria-label="Project settings" title="Project settings" onClick={onProjectSettings}>⚙️</button> : ''}
      </div>
      {projectName.length > 40 ? <span className="project-name-tooltip" role="tooltip">{projectName}</span> : ''}
    </div>
    {/* TEMPORARY COMPONENT FILTER FEATURE: Remove this selector when temporary graph component filtering is retired. */}
    <label className="component-switcher">
      <span className="visually-hidden">Current component</span>
      <select aria-label="Current component" className="component-selector" value={componentName} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => onComponentChange(event.currentTarget.value)}>
        {componentNames.map((name: string) : ReactElement => <option key={`component-${name}`} value={name}>{name === '' ? '""' : name}</option>)}
      </select>
    </label>
    <button type="button" className="chat-panel-toggle" aria-label="Toggle chat panel" aria-expanded={chatState === 'open'} onClick={onChatToggle}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M4 14h16v6H4z" />
        <path d="M4 14h16" />
      </svg>
    </button>
  </header>;
}
