import type { ArchitecturalModule } from '../architecture/index';

export declare abstract class GlossaryModule extends ArchitecturalModule {}

export function Glossary() {
  return <section className="pane semantics-pane semantics-glossary-pane" aria-labelledby="semantics-glossary-title">
    <div className="pane-heading">
      <h2 id="semantics-glossary-title">Glossary</h2>
    </div>
    <div className="semantics-content">Glossary entries will appear here.</div>
  </section>;
}
