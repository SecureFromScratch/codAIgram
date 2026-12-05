import type { ArchitecturalModule } from '../architecture/index';
import { Glossary } from '../glossary/index';
import { References } from '../references/index';

export declare abstract class SemanticsWorkspaceModule extends ArchitecturalModule {}

export function SemanticsWorkspace() {
  return <section className="semantics-page" aria-labelledby="semantics-page-title">
    <h1 id="semantics-page-title" className="semantics-page-heading">Semantics</h1>
    <section className="workspace semantics-workspace" aria-label="Semantics panes">
      <Glossary />
      <References />
    </section>
  </section>;
}
