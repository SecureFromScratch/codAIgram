import type { ArchitecturalModule } from '../architecture/index';

export declare abstract class ReferencesModule extends ArchitecturalModule {}

export function References() {
  return <section className="pane semantics-pane semantics-references-pane" aria-labelledby="semantics-references-title">
    <div className="pane-heading">
      <h2 id="semantics-references-title">References</h2>
    </div>
    <div className="semantics-content">Semantic references will appear here.</div>
  </section>;
}
