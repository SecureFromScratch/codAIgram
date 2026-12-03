# Test sequence diagrams

## Goal

When a test is selected in the Tests view, retrieve its scanner-generated
`.flow.json` through the VS Code bridge and render a UML sequence diagram.
Work test-first: add a focused failing test, implement the behavior, then record
the evidence here. Keep generated flow files beside scanner test cases and do
not store absolute machine paths in the server inventory.

## Decisions

- Inventory identifies the case source and generated flow with a workspace
  folder name and a forward-slash relative path. It also records the source
  file's last scanner-observed modification time.
- The bridge request carries the selected project, the selected workspace
  folder, and the relative flow path. The extension validates the path and
  verifies that the resolved file is inside exactly one selected workspace.
- Browser code uses the shared `BridgeClient` API. Extension, mock bridge, and
  browser share the same request and response types.
- Reading a generated flow and generating or refreshing one are separate
  operations.
- Diagram lanes are ordered by first appearance in the depth-first call walk.
  Recursive calls point back to the participant named by their recursive route.
- A generated flow JSON has ordered top-level fields `testname`, `testType`, and
  `calls`. `testType` copies the test metadata category, or is `null` when the
  source test has no category metadata.

## Implementation journal

| Behavior | Status | Evidence |
| --- | --- | --- |
| Scanner creates or refreshes bounded `.flow.json` sidecars beside cases | Green | `scanner/tests/flow-generation.test.ts` |
| Scanner uploads workspace-relative case and flow locations plus file mtime | Green | `scanner/tests/flow-inventory.test.ts` |
| Server validates and returns flow/source metadata in `getTests` | Green | `server/tests/api/flow-inventory.test.ts`; covers timestamp-only metadata updates and unsafe paths |
| `getTests` returns the test definition path and the latest scanner-recorded file modification time | Green | `server/tests/api/cases/test-source-metadata.case.ts` |
| Shared bridge protocol validates safe paths, bounded call trees, and recursive routes that resolve to a known call path | Green | `bridge-protocol/tests/test-flow-request.test.ts`; invalid routes were added red first |
| Scanner generates a sidecar and the actual VS Code extension reads it over the bridge | Green | `codAIgram-bridge/tests/suite/extension.test-flow-response.case.ts`; the isolated scenario runs the scanner before launching VS Code |
| Extension rejects malformed shapes, missing files, unselected/ambiguous roots, and symlink escapes | Green | One-test modules under `codAIgram-bridge/tests/suite/extension.test-flow-*.case.ts`; the symlink case failed red before canonical path containment was added |
| Extension reports malformed JSON as a stable unreadable-flow error | Green | `codAIgram-bridge/tests/suite/extension.test-flow-malformed.case.ts`; logs the parser reason and returns the stable read error |
| Browser reads selected flow through BridgeClient and shows nested calls | Green | `server/tests/visual/cases/tests-inventory/renders-selected-flow.case.ts` |
| Scanner-generated inventory reaches the browser through `updateTests`/`getTests`, then the selected flow renders | Green | `server/tests/visual/cases/tests-inventory/scanner-uploaded-flow.case.ts`; scanner runs against a temporary case and uploads to the live visual API |
| Render participant lanes, lifelines, and call arrows between their actual lanes | Green | Same visual case checks message endpoints and arrow geometry |
| A delayed response from an earlier selection cannot replace the latest selected flow | Green | `server/tests/visual/cases/tests-inventory/late-flow-response.case.ts`; the mock bridge can delay a flow response |
| Changing workspace selection invalidates a pending flow response and any loaded diagram | Green | `server/tests/visual/cases/tests-inventory/workspace-change-during-flow.case.ts`; this test was red before client invalidation logic was added |
| Switching projects clears the prior project's selected flow | Green | `server/tests/visual/cases/tests-inventory/project-switch-clears-flow.case.ts` |
| Selecting a test without a flow sidecar clears the previously selected diagram | Green | `server/tests/visual/cases/tests-inventory/no-flow-after-selected-flow.case.ts` |
| Render recursive calls as leftward arrows to their referenced participant | Green | `server/tests/visual/cases/tests-inventory/renders-recursive-flow.case.ts` |
| Large generated flows remain reachable in both scroll directions | Green | `server/tests/visual/cases/tests-inventory/large-flow-scroll.case.ts`; checks 20 method participants and 200 calls |
| Expose participant names and ordered call descriptions to assistive technology | Green | Same visual case queries the figure and both named lists by accessible roles |
| Empty flow has a visible explanation | Green | `server/tests/visual/cases/tests-inventory/empty-flow.case.ts` |
| Missing flow has a readable error message instead of a protocol code | Green | `server/tests/visual/cases/tests-inventory/missing-flow.case.ts`; `BridgeClient` translates test-flow errors |
| Selecting a test without flow metadata shows unavailable state and removes the prior diagram | Green | `server/tests/visual/cases/tests-inventory/no-flow-after-selected-flow.case.ts` |
| Changing projects does not retain the prior selected flow | Green | `server/tests/visual/cases/tests-inventory/project-switch-clears-flow.case.ts` |
| Select a test and read its diagram using only keyboard activation | Green | `server/tests/visual/cases/tests-inventory/keyboard-flow-selection.case.ts`; keyboard case and full flow-diagram suite pass |
| Visual flow cases establish bridge/workspace state through dev test hooks, not settings clicks | Green | `client/src/main.tsx` test hooks and `server/tests/visual/semantic-chat.ts`; sequence diagram suite passes 11/11 |

## Next tests and open work

No known required feature work remains. The scanner, server, shared protocol, extension,
and client legs have focused coverage. Final focused verification: browser flow suite
11/11, scanner flow tests 2/2, and isolated VS Code extension flow-path scenario 7/7.

The complete VS Code bridge test suite was also run; 53 tests passed and one
unrelated clipboard nonce-rotation test failed because the clipboard read was empty.
The isolated test-flow-path scenario passed independently.

## Journal notes

- Visual inventory fixtures must update the in-memory repository and reload the
  page before selecting a test; the app fetches `getTests` on page load.
- Participant assertions should target participant elements specifically.
  Searching all text inside the diagram also finds each participant name in its
  message rows.
- Bridge error codes should be translated at the client boundary into useful
  user-facing messages; raw protocol codes are not suitable UI text.
- The extension integration scenario compiles and runs the scanner, then opens
  the generated sidecar from a disposable VS Code workspace. The normal
  esbuild extension bundle now succeeds during `npm test` after the workspace
  permission change.
- Each extension test scenario is now a separate `.case.ts` module with its
  own prompt provenance; `npm run check:gates` passes for the bridge package.
- The visual harness builds in Vite test mode with dev-only window hooks; the
  production application build does not expose those hooks.
