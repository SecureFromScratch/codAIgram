# Scanner tests

Scanner discovers `test(...)` and `it(...)` calls in every source file under
the scan roots. Each test's group is derived from the source file name. A
`TEST_CASE_METADATA` object is optional; tests without it use an empty prompt
and prompt history, and derive their description and name from the test title.

Running Scanner with `--types test` writes or refreshes a flow sidecar beside
each source file containing tests. One test in a file uses `<file>.flow.json`;
multiple tests use numbered `.N.flow.json` sidecars. Each flow records the test
callback's statically resolved calls; recursive calls point to the first node's
route so the flow stays finite. The `test-fixtures/mock-regular-tests` fixture and
`regular-test-files.test.ts` cover ordinary test files with no case modules or
metadata. Run `npm run test:flows --workspace=codaigram-scanner` to verify
generation and refresh behavior.
