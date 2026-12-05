# codAIgram: executive summary

codAIgram helps people understand a software project by turning information
about its code and tests into diagrams they can explore. It brings the
structure of a project, its tests, and questions about its code into one
workspace.

```mermaid
flowchart LR
    Project[Explore a software project] --> Visuals[See its structure and tests]
    Visuals --> Understanding[Investigate and build understanding]
```

A user selects a project whose code and tests have been scanned. The Classes
page shows classes and their relationships as a diagram; selecting classes
reveals a text description that can be edited to explore changes. The Tests
page lists tests and can show a selected test's flow as a sequence diagram.

A connection to the VS Code bridge lets the user view available source code
and ask questions about a class or member in chat. This keeps the question
close to the part of the project the user is examining.

The project inventory comes from scanned project data. Class diagram edits are
currently held in the browser and are not automatically saved back to the
project. The Semantics page is a placeholder for future glossary and reference
features.

For implementation details, see the [client architecture](client-architecture.md).
