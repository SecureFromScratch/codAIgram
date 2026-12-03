import assert from "node:assert/strict";
import test from "node:test";
import { isSafeTestFlowPath, isTestFlow } from "../../dist/testFlow.js";
import type { ProtocolTestCaseMetadata } from "../test-case-metadata.js";

interface FlowCallFixture {
  // UNTRUST-ALLOW-NULLISH: The flow fixture preserves the wire format null marker for absent module names so the test exercises the same persisted representation that scanner and bridge clients exchange.
  readonly module?: unknown;
  // UNTRUST-ALLOW-NULLISH: The flow fixture preserves the wire format null marker for calls that do not belong to a class, matching production scanner output and preventing the test from silently changing the public protocol shape.
  readonly classOrInterface?: unknown;
  readonly object?: unknown;
  readonly parameters?: readonly FlowParameterFixture[];
  readonly recursiveCall?: readonly string[];
  readonly line?: unknown;
}

interface FlowParameterFixture {
  readonly name: string;
  readonly type: string;
  readonly value: unknown;
}

interface FlowCallCandidate {
  module: unknown;
  classOrInterface: unknown;
  object: unknown;
  singleton: unknown;
  calltype: unknown;
  call: unknown;
  line: unknown;
  parameters: unknown;
  "return-type": unknown;
  recursiveCall?: readonly string[];
}

// UNTRUST-ALLOW-NULLISH: The flow format deliberately uses null for absent receiver details, and the validator test must exercise that exact serialized protocol representation written by the scanner rather than inventing a test-only shape.
const NULL_VALUE: null = null;

export const TEST_CASE_METADATA: ProtocolTestCaseMetadata = {
  title: "validates a workspace-scoped request to read a test flow",
  testType: "internalApi",
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/29 00:00", text: "Add a bridge protocol contract for reading a generated test flow using its selected workspace folder and relative path." },
    ],
  },
};

function callFixture(name: string, options: FlowCallFixture = {}): FlowCallCandidate {
  const candidate: FlowCallCandidate = {
    module: NULL_VALUE,
    classOrInterface: NULL_VALUE,
    object: NULL_VALUE,
    singleton: false,
    calltype: "function",
    call: name,
    line: 1,
    parameters: [],
    "return-type": "void",
  };
  if ("module" in options) candidate.module = options.module;
  if ("classOrInterface" in options) candidate.classOrInterface = options.classOrInterface;
  if ("object" in options) candidate.object = options.object;
  if ("parameters" in options) candidate.parameters = options.parameters;
  if ("recursiveCall" in options) candidate.recursiveCall = options.recursiveCall;
  if ("line" in options) candidate.line = options.line;
  return candidate;
}

function flow(calls: readonly FlowCallCandidate[], testType: unknown = "internalApi"): unknown {
  return { testname: "sample", testType, calls };
}

export function registerTestFlowRequestCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    assert.equal(isSafeTestFlowPath("source project/cases/sample case.flow.json"), true);
    assert.equal(isSafeTestFlowPath("../outside.case.flow.json"), false);
    assert.equal(isSafeTestFlowPath("C:/outside/sample.case.flow.json"), false);
    assert.equal(isSafeTestFlowPath("tests/../outside.case.flow.json"), false);
    assert.equal(isSafeTestFlowPath("tests/cases/sample.json"), false);

    const leaf: FlowCallCandidate = callFixture("leaf");
    const rootWithLeaf: FlowCallCandidate = callFixture("root", {
      parameters: [{ name: "source", type: "string", value: leaf }],
    });
        const assertionValue1: unknown = isTestFlow(flow([rootWithLeaf]));
assert.equal(assertionValue1, true);

    const platformPathCall: FlowCallCandidate = callFixture("join", {
      module: "node:path",
      classOrInterface: "PlatformPath",
      object: "path",
    });
        const assertionValue2: unknown = isTestFlow(flow([platformPathCall], "webapi"));
assert.equal(assertionValue2, true);

    const nestedActualCall: FlowCallCandidate = callFixture("buildChatPromptOptions", {
      module: "../dist/chat-workspace-options.js",
      parameters: [
        {
          name: "projectName",
          type: "string",
          value: "mock-project",
        },
      ],
    });
    const expectCall: FlowCallCandidate = callFixture("expect", {
      module: "@vitest/expect",
      classOrInterface: "Assertion",
      parameters: [
        {
          name: "actual",
          type: "unknown",
          value: nestedActualCall,
        },
      ],
    });
    const assertionCall: FlowCallCandidate = callFixture("toEqual", {
      module: "@vitest/expect",
      classOrInterface: "Assertion",
      object: expectCall,
      parameters: [
        {
          name: "expected",
          type: "unknown",
          value: "expected value",
        },
      ],
    });
        const assertionValue3: unknown = isTestFlow(flow([assertionCall], "internalApi"));
assert.equal(assertionValue3, true);

    const invalidReceiver: FlowCallCandidate = callFixture("join", { object: 42 });
        const assertionValue4: unknown = isTestFlow(flow([invalidReceiver], NULL_VALUE));
assert.equal(assertionValue4, false);
    const invalidLine: FlowCallCandidate = callFixture("join", { line: 0 });
    const assertionValueInvalidLine: unknown = isTestFlow(flow([invalidLine]));
    assert.equal(assertionValueInvalidLine, false);
    const nonIntegerLine: FlowCallCandidate = callFixture("join", { line: 1.5 });
    const assertionValueNonIntegerLine: unknown = isTestFlow(flow([nonIntegerLine]));
    assert.equal(assertionValueNonIntegerLine, false);
    const missingLine: FlowCallCandidate = { ...callFixture("join"), line: undefined };
    const assertionValueMissingLine: unknown = isTestFlow(flow([missingLine]));
    assert.equal(assertionValueMissingLine, false);
        const assertionValue5: unknown = isTestFlow(flow([callFixture("root", { recursiveCall: ["root"] })], "playwright"));
assert.equal(assertionValue5, true);

    const unknownRecursiveTarget: FlowCallCandidate = callFixture("leaf", { recursiveCall: ["missing"] });
    const rootWithUnknownRecursiveTarget: FlowCallCandidate = callFixture("root", {
      parameters: [
        {
          name: "source",
          type: "string",
          value: unknownRecursiveTarget,
        },
      ],
    });
        const assertionValue6: unknown = isTestFlow(flow([rootWithUnknownRecursiveTarget]));
assert.equal(assertionValue6, false);

    const recursiveRoot: FlowCallCandidate = callFixture("root", { recursiveCall: ["root"] });
    const rootWithRecursiveLeaf: FlowCallCandidate = callFixture("root", {
      parameters: [{ name: "source", type: "string", value: recursiveRoot }],
    });
        const assertionValue7: unknown = isTestFlow(flow([rootWithRecursiveLeaf]));
assert.equal(assertionValue7, true);

    const recursiveLeaf: FlowCallCandidate = callFixture("leaf", { recursiveCall: ["root", "child"] });
    const recursiveChild: FlowCallCandidate = callFixture("child", {
      parameters: [{ name: "source", type: "string", value: recursiveLeaf }],
    });
    const recursiveTree: FlowCallCandidate = callFixture("root", {
      parameters: [{ name: "source", type: "string", value: recursiveChild }],
    });
        const assertionValue8: unknown = isTestFlow(flow([recursiveTree]));
assert.equal(assertionValue8, true);

    const wrongRouteLeaf: FlowCallCandidate = callFixture("leaf", { recursiveCall: ["root", "missing"] });
    const wrongRouteRoot: FlowCallCandidate = callFixture("root", {
      parameters: [{ name: "source", type: "string", value: wrongRouteLeaf }],
    });
        const assertionValue9: unknown = isTestFlow(flow([wrongRouteRoot]));
assert.equal(assertionValue9, false);

        const assertionValue10: unknown = isTestFlow(flow([callFixture("root", { recursiveCall: [] })]));
assert.equal(assertionValue10, false);
        const assertionValue11: unknown = isTestFlow(flow([callFixture("root", { recursiveCall: ["root"] })]));
assert.equal(assertionValue11, true);
    const legacySubcalls: FlowCallCandidate & { subcalls: readonly unknown[] } = {
      module: NULL_VALUE,
      classOrInterface: NULL_VALUE,
      object: NULL_VALUE,
      singleton: false,
      calltype: "function",
      call: "root",
      line: 1,
      parameters: [],
      "return-type": "void",
      subcalls: [],
    };
        const assertionValue12: unknown = isTestFlow(flow([legacySubcalls]));
assert.equal(assertionValue12, false);
        const assertionValue13: unknown = isTestFlow(flow([{ call: "legacyOpaqueCall" } as FlowCallCandidate]));
assert.equal(assertionValue13, false);

    // UNTRUST-ALLOW-NULLISH: This malformed fixture deliberately supplies literal null as the argument payload to verify that the validator rejects an empty parameter type even when its value is a valid JSON null.
    const invalidParameter: FlowCallFixture = { parameters: [{ name: "x", type: "", value: null }] };
        const assertionValue14: unknown = isTestFlow(flow([callFixture("invalid", invalidParameter)]));
assert.equal(assertionValue14, false);
    const parameterWithoutValue: FlowCallCandidate = {
      module: NULL_VALUE,
      classOrInterface: NULL_VALUE,
      object: NULL_VALUE,
      singleton: false,
      calltype: "function",
      call: "missing-value",
      line: 1,
      parameters: [{ name: "x", type: "string" }],
      "return-type": "void",
    };
        const assertionValue15: unknown = isTestFlow(flow([parameterWithoutValue]));
assert.equal(assertionValue15, false);
        const assertionValue16: unknown = isTestFlow(flow([], NULL_VALUE));
assert.equal(assertionValue16, true);
        const assertionValue17: unknown = isTestFlow({ testname: "", testType: "internalApi", calls: [] });
assert.equal(assertionValue17, false);
        const assertionValue18: unknown = isTestFlow({ testname: "sample", calls: [] });
assert.equal(assertionValue18, false);
        const assertionValue19: unknown = isTestFlow({ testname: "sample", testType: "unknown", calls: [] });
assert.equal(assertionValue19, false);
  });
}
