# Client architecture

This document describes the current codAIgram browser client, rather than a
planned architecture. The diagrams show responsibilities and dependencies;
the layer 2 boxes are represented by client folder modules. They are not
independently deployed services.

## Layer 1: high-level view

```mermaid
flowchart LR
    User[User] --> Shell[Application shell and navigation]
    Shell --> Classes[Classes workspace]
    Shell --> Tests[Tests workspace]
    Shell --> Semantics[Semantics workspace]
    Shell --> Integration[Project and VS Code integration]
    Classes <--> Model[In-memory class model]
    Tests --> Integration
    Classes --> Integration
    Integration <--> API[CodAIgram server HTTP API]
    Integration <--> Bridge[VS Code bridge client API]
    Bridge <--> Extension[VS Code bridge extension]
    Shell <--> Storage[Browser local storage]
    Integration <--> Storage
```

- **Application shell and navigation** selects the project and the Classes,
  Tests, or Semantics page. It also owns the chat panel and settings dialogs.
- **Classes workspace** provides the DSL editor and class diagram canvas. It
  edits and displays the active in-memory model; the editor is only a view of
  selected classes, not the entire inventory.
- **Tests workspace** displays the project's test inventory and renders a
  selected test's generated flow as a sequence diagram.
- **Semantics workspace** currently displays Glossary and References
  placeholders; it does not yet provide a semantic data store or editor.
- **In-memory class model** holds class details for the active project and
  tracks changes. It can also be replaced with another model instance.
- **Project and VS Code integration** loads project data over HTTP and uses
  the shared bridge client API for workspace information, code, chat, and test
  flows. The server and VS Code extension are external to the client.
- **Browser local storage** retains selected project, panel proportion, bridge
  session, and workspace selections. It is not the class or test database.

## Layer 2: component breakdown

Each subgraph below corresponds to a box in the high-level view. The arrows
show principal calls or data flow, not a complete import graph. The server,
bridge extension, and browser storage are outside the application.

```mermaid
flowchart TB
    subgraph Shell[Application shell and navigation]
        App[App: project and page state]
        Topbar[Topbar and project selector]
        Dialogs[Project and bridge settings dialogs]
        Chat[Chat panel and Ask about context]
        App --> Topbar
        App --> Dialogs
        App --> Chat
    end

    subgraph Classes[Classes workspace]
        Workspace[Workspace: selection and projection state]
        Editor[CodeMirror editor]
        Highlight[DSL highlighting and diagnostics]
        Canvas[JointJS canvas, context menus and tooltips]
        Projection[Class details to diagram and signatures]
        Workspace --> Editor
        Editor --> Highlight
        Workspace --> Projection
        Projection --> Canvas
        Canvas --> Workspace
    end

    subgraph Model[In-memory class model]
        Current[Model.current: active ClassWorkspaceModel]
        Inventory[ClassDetails map and attribute history]
        Parser[Model.parse and provisional DSL parser]
        Decompile[Model.decompile]
        Events[Change subscriptions and class-chain lookup]
        Current --> Inventory
        Current --> Events
        Parser --> Current
        Current --> Decompile
    end

    subgraph Tests[Tests workspace]
        TestTree[Test groups and selection]
        Sequence[Sequence diagram view]
        FlowProjection[Test flow to sequence messages]
        Assertions[AssertionsPretifier]
        TestTree --> Sequence
        Sequence --> FlowProjection
        FlowProjection --> Assertions
    end

    subgraph Semantics[Semantics workspace]
        Glossary[Glossary placeholder]
        References[References placeholder]
    end

    subgraph Integration[Project and VS Code integration]
        ProjectAPI[Project HTTP client]
        ClassAPI[Class inventory HTTP client]
        TestAPI[Test inventory HTTP client]
        BridgeAdapter[Bridge session and workspace adapter]
        PromptOptions[Chat workspace and prompt options]
        Protocol[Shared bridge-protocol client]
        BridgeAdapter --> Protocol
        PromptOptions --> Protocol
    end

    subgraph Persistence[Browser local storage]
        StorageAdapter[app-storage: namespaced keys]
    end

    Topbar --> ProjectAPI
    App --> ClassAPI
    App --> TestAPI
    App --> BridgeAdapter
    Chat --> PromptOptions
    TestTree --> Protocol
    Canvas --> Protocol
    Editor --> Parser
    Workspace --> Current
    Workspace --> Decompile
    ClassAPI --> Current
    App --> StorageAdapter
    Workspace --> StorageAdapter
    BridgeAdapter --> StorageAdapter
    ProjectAPI --> Server[Server HTTP API]
    ClassAPI --> Server
    TestAPI --> Server
    Protocol --> Extension[VS Code bridge extension]
```

### Shell and project lifecycle

`App` in `client/src/app/index.tsx` owns the selected mode and project, loading and
error states, dialogs, bridge connection, chat context, and test-flow state.
It loads the project list, restores a saved selection when it is still
available, and loads classes and tests for the selected project. A project
change replaces the active class model and resets the relevant views. HTTP
requests use `client/src/client_utils/index.ts`, which logs requests and responses.

### Classes, editor and model

On a successful class inventory load, the client creates a new
`ClassWorkspaceModel`, assigns it to `Model.current`, and initializes it with
the server's class details. The map is currently keyed by class **name**, not
by a stable storage ID. `initClasses` reconciles a full inventory;
`updateClasses` applies only supplied classes. The model records per-attribute
changes and exposes filtered subscriptions and class-chain lookup.

CodeMirror holds the visible DSL text and supplies highlighting, diagnostic
marks, undo, and editor interactions. For a valid edit, `Workspace` parses the
text and calls `Model.parse` for each class block before updating the active
model. Selection and chain actions use model data and `Model.decompile` to put
class descriptions back into the editor. Clearing the editor does not clear
hidden classes from the model.

The canvas is a JointJS projection. `class-projection`, `model`, and
`signatures` translate class details and DSL into diagram and display
information; `Canvas` in `canvas/index.tsx` manages shapes, links, interaction and
hover tooltips. This is not yet a pure subscription-driven renderer: the
workspace also maintains React diagram/selection state and explicitly updates
the projection during editor changes. Invalid text can preserve the last
valid diagram or produce a recoverable partial projection. The provisional
grammar is described in [class-diagram-dsl.md](class-diagram-dsl.md).

Class edits in this browser workspace are in-memory; editing does not itself
persist them to the server. The class inventory response's latest-change data
is translated into display annotations for changed and deleted members.

### Tests and sequence diagrams

`tests-inventory/index.ts` fetches and checks project test details. The Tests page
organizes them into groups. When a test is selected, `App` requests its flow
file through the bridge client using the selected workspace; loading failures
are represented in the page state. `test-sequence/index.ts` converts the flow into
participants and call, return, recursion, assertion, and resume messages.
`AssertionsPretifier` formats supported assertions, and `SequenceDiagram` in
`sequence-diagram/index.tsx` renders the result. The flow is supplied by the bridge, not by the
class model.

### Integration and storage boundaries

The `projects`, `class-inventory-api`, and `tests-inventory` modules access the server's
HTTP API. `vscode-bridge/index.ts` manages connection/session details through
`@codaigram/bridge-protocol/client`; `App` calls that client for workspace
folders, test flows, source code and AI prompts. `chat-workspace/index.ts` derives
prompt workspace options. Source code shown in a tooltip is fetched via the
bridge rather than stored in class details.

`app-storage/index.ts` namespaces browser local-storage keys. The bridge endpoint
and opaque session ID can be restored for reconnection; the pairing link is
not persisted as the session. Workspace selections, project selection and
panel width are also local preferences. Server data, bridge data and local
preferences have separate lifetimes.

### Module organization

Each client folder module exposes its public declarations through its
`index.ts` or `index.tsx`; other client modules import through that entry
point. The browser entry point is `client/src/main.tsx`.

Module marker types extend `ArchitecturalModule` in `architecture/index.ts`.
They are declared as type-only abstract classes, so the markers do not create
runtime instances. The base currently has no abstract requirements: the
information each module must provide has not yet been chosen. TypeScript
also supports using an interface for that contract.

| Layer 2 responsibility | Client module folders |
| --- | --- |
| Shell, top bar, dialogs and chat | `app`, `topbar`, `project-dialogs`, `chat-panel` |
| Classes workspace, editor, diagnostics and canvas | `classes-workspace`, `editor`, `dsl-highlighting`, `canvas` |
| Class projection and signatures | `class-projection`, `signatures` |
| Active model, inventory, parsing, decompilation and events | `model-current`, `class-model`, `class-parser`, `model`, `class-decompiler`, `model-events` |
| Tests workspace and sequence diagram | `tests-workspace`, `sequence-diagram`, `test-sequence`, `assertions-pretifier` |
| Semantics placeholders | `semantics-workspace`, `glossary`, `references` |
| Project, class and test API clients | `projects`, `class-inventory-api`, `tests-inventory` |
| Bridge and chat workspace | `vscode-bridge`, `bridge-protocol`, `chat-workspace`, `workspace-folders` |
| Local storage and shared UI utilities | `app-storage`, `ui-state`, `click-timer`, `client_utils` |

Shared contracts are in `shared/src/class-types.ts`,
`shared/src/model/test.ts`, and `bridge-protocol/src/`.

For startup and local services see [startup.md](startup.md); server storage and
response details are in [class-storage-and-api.md](class-storage-and-api.md).
