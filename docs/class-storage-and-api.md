# Class modification storage and API schemas

This document describes the Firestore Native-mode representation used by the
local server and the public class-query responses. It is a persistence and API
contract description, not a browser/client model. Inputs are validated at the
Mandate/VV boundary and persisted values are revalidated before use.

## Storage

Each project has a separate Firestore document namespace. For project
`mock-project`, `projects/mock-project/classes_snapshots/{className}` is the
current versioned snapshot for a class. Other projects use their own
`projects/{projectName}` document and cannot read this project's collections.
Each successful class or test write also creates or updates that project's
root document. `GET /api/getProjects` returns the sorted names of registered
projects, including projects with no class snapshots but a test inventory.
The snapshot's `value` contains the current class state:

```text
CurrentClass
  name: string
  component: string
  nonCryptoGuid?: UUID v4-like identifier; never a secret or security token
  usage?: "ex"
  sourceFile?: string
  modifiedAt?: ISO-8601 string
  state?: "partial" | "deleted" | "delegate" | "union" | "alias" | "module"
  methods: CurrentMember[]
  relations: CurrentRelation[]

CurrentMember
  name: string
  overloads: CurrentOverload[]
  origin: Origin
  changedAt: ISO-8601 string | "unknown"

CurrentOverload
  args: FieldType[]
  origin: Origin
  changedAt: ISO-8601 string | "unknown"

CurrentRelation
  kind: "OWNS" | "REF" | "UNK"
  name: string
  target: string
  many: boolean
  origin: Origin
  changedAt: ISO-8601 string | "unknown"

Origin
  kind: "scan" | "ai" | "user"
  name: string
  version: string
```

The origin and `changedAt` fields in a snapshot are internal reconstruction
data. They are not returned in `getClasses.classes`.

Each snapshot document also holds `revisionCount` and, after a rename,
`historyName`. Immutable revision documents live at
`projects/{projectName}/classes_snapshots/{historyName}/revisions/{zero-padded ordinal}`:

```text
ClassRevision
  nonCryptoGuid?: string
  origin: Origin
  when: ISO-8601 string | "unknown"
  changes: ClassChange[]
```

One revision stores the origin and time once for the complete class update.
`ClassChange` is one of:

- `rename`: previous and new class name.
- `component`: previous and new component identifier.
- `class`: state transition among `complete`, `partial`, `deleted`, `delegate`, `union`, `alias`, and `module`.
- `usage`: transition between `ex` and `none`.
- `source`: a source-file path change, with previous and new `{ sourceFile, modifiedAt }` context.
- `member`: previous and new member, or `absent`, plus overload rename pairs.
- `relation`: previous and new relation, or `absent`.

Refreshing only `modifiedAt` updates the current snapshot but is not a semantic change: it creates no
revision, does not alter `lastChange`, and is absent from `getClassesHistory`. This preserves the
timestamp for a future git-status-like view without showing an unchanged class as modified.

`projects/{projectName}/classes_metadata/last_class_change` is the one
project-wide latest class change. It stores `origin`, Firestore server
`changedAt`, and its complete list of changed class deltas.
`projects/{projectName}/classes_revision_ids` stores version-tag/time pairs for
revision-ID lookups. `projects/{projectName}/classes_class_guids` reserves generated class IDs to
detect collisions. Versioned snapshots are the only class storage read by the
Firestore repository. The older flat `classes` collection is ignored; convert
or rescan any data that exists only there before relying on it.

## `GET /api/{projectName}/getClasses`

The request optionally accepts a `component` query parameter validated as
`FileName | ""`. When provided, an empty value selects top-level classes;
for example, `GET /api/my-project/getClasses?component=` returns only top-level
classes. When omitted, the route returns classes from every component.

The response is deliberately an inventory plus the most recent project-wide
change. A class entry has no origin, `changedAt`, revision ordinal, or deleted
member history.

```text
{
  classes: ClassDetails[],
  lastChange?: {
    origin: Origin,
    changedAt: ISO-8601 string,
    classes: LatestClassDelta[]
  }
}

ClassDetails
  name: string
  component: FileName | ""
  usage?: "ex"
  sourceFile?: string
  modifiedAt?: ISO-8601 string
  state?: "partial" | "deleted" | "delegate" | "union" | "alias" | "module"
  methods: { name: string, overloads: FieldType[][] }[]
  relations: { kind: "OWNS" | "REF" | "UNK", name: string,
               target: string, many: boolean }[]

LatestClassDelta
  name: string
  status: "added" | "modified" | "deleted"
  renameOf?: string
  changes: ClassChange[]
```

`lastChange` is omitted until a changing class update succeeds. A no-op update
and any test-inventory update leave it unchanged. It contains all changes in
the latest batch, not a filtered subset.

All project names are validated path parameters and are passed to repository
methods as their first argument. Other class routes use the same prefix:
`POST /api/{projectName}/classesDetails`,
`POST /api/{projectName}/getClassesHistory`,
`POST /api/{projectName}/getRevisionIds`, and
`POST /api/{projectName}/updateClasses`. Test-inventory routes are scoped the
same way. The scanner uses its CLI project name as the path parameter.

`POST /api/createProject` accepts `{ projectName }` and registers an empty
project. The UI selects the created project after success; its initial
`getClasses` response has an empty `classes` array, so the editor and diagram
start empty. Project names use the same 1–100 character alphanumeric, underscore,
and hyphen validation as other project APIs.

## `POST /api/{projectName}/getClassesHistory`

Request:

```json
{ "classNames": ["ClassDetails", "Task"] }
```

The response contains one record for each selected, current class. It is the
only public endpoint for per-class, per-member, and per-overload provenance:

```text
ClassHistory
  name: string
  component: FileName | ""
  usage?: "ex"
  state?: "partial" | "deleted" | "delegate" | "union" | "alias" | "module"
  renames: { from: string, to: string, origin: Origin, when: string }[]
  methods: HistoryMember[]
  relations: HistoryRelation[]

HistoryMember
  name: string
  status: "active" | "deleted"
  overloads: HistoryOverload[]
  origin: Origin
  changedAt: string
  history: { origin: Origin, when: string, value: Member | "deleted" }[]

HistoryOverload
  args: FieldType[]
  status: "active" | "deleted"
  origin: Origin
  changedAt: string
  history: { origin: Origin, when: string, value: Overload | "deleted" }[]

HistoryRelation
  kind, name, target, many
  status: "active" | "deleted"
  origin: Origin
  changedAt: string
  history: { origin: Origin, when: string, value: Relation | "deleted" }[]
```

Deleted members, overloads, relations, and classes remain available here with
their final deletion event. This lets callers reconstruct every change to the
selected class without making `getClasses` carry historical data for the whole
inventory.
