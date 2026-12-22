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
  property?: unknown;
  line: unknown;
  parameters: unknown;
  "return-type": unknown;
  recursiveCall?: readonly string[];
}

// UNTRUST-ALLOW-NULLISH: The flow format deliberately uses null for absent receiver details, and the validator test must exercise that exact serialized protocol representation written by the scanner rather than inventing a test-only shape.
const NULL_PROTOCOL_SENTINEL: null = null;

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
    module: NULL_PROTOCOL_SENTINEL,
    classOrInterface: NULL_PROTOCOL_SENTINEL,
    object: NULL_PROTOCOL_SENTINEL,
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

function flow(calls: readonly unknown[], testType: unknown = "internalApi"): unknown {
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
    const leafParameterFlowIsValid: unknown = isTestFlow(flow([rootWithLeaf]));
    assert.equal(leafParameterFlowIsValid, true);

    const platformPathCall: FlowCallCandidate = callFixture("join", {
      module: "node:path",
      classOrInterface: "PlatformPath",
      object: "path",
    });
    const webApiFlowIsValid: unknown = isTestFlow(flow([platformPathCall], "webapi"));
    assert.equal(webApiFlowIsValid, true);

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
    const assertionFlowIsValid: unknown = isTestFlow(flow([assertionCall], "internalApi"));
    assert.equal(assertionFlowIsValid, true);

    const unwrapCall: FlowCallCandidate = callFixture("_unsafeUnwrap", {
      module: "neverthrow",
      classOrInterface: "Ok",
      object: "scoped",
    });
    unwrapCall.calltype = "object";
    const projectNameAccess: FlowCallCandidate = {
      module: NULL_PROTOCOL_SENTINEL,
      classOrInterface: NULL_PROTOCOL_SENTINEL,
      object: unwrapCall,
      singleton: false,
      calltype: "prop",
      call: NULL_PROTOCOL_SENTINEL,
      property: "projectName",
      line: 2,
      parameters: [],
      "return-type": "string",
    };
    const propertyAssertion: FlowCallCandidate = callFixture("equal", {
      module: "node:assert/strict",
      object: "assert",
      parameters: [
        {
          name: "actual",
          type: "unknown",
          value: projectNameAccess,
        },
        {
          name: "expected",
          type: "string",
          value: "\"project-one\"",
        },
      ],
    });
    const propertyFlowIsValid: unknown = isTestFlow(flow([propertyAssertion]));
    assert.equal(propertyFlowIsValid, true);
    const arrayFlowWithNestedPropertyIsRejected: unknown = isTestFlow(flow([callFixture("array-value", {
      parameters: [{
        name: "actual",
        type: "unknown",
        value: [projectNameAccess],
      }],
    })]));
    assert.equal(arrayFlowWithNestedPropertyIsRejected, false);

    const invalidReceiver: FlowCallCandidate = callFixture("join", { object: 42 });
    const nonStringReceiverIsRejected: unknown = isTestFlow(flow([invalidReceiver], NULL_PROTOCOL_SENTINEL));
    assert.equal(nonStringReceiverIsRejected, false);
    const invalidLine: FlowCallCandidate = callFixture("join", { line: 0 });
    const zeroBasedFlowLineIsRejected: unknown = isTestFlow(flow([invalidLine]));
    assert.equal(zeroBasedFlowLineIsRejected, false);
    const nonIntegerLine: FlowCallCandidate = callFixture("join", { line: 1.5 });
    const fractionalFlowLineIsRejected: unknown = isTestFlow(flow([nonIntegerLine]));
    assert.equal(fractionalFlowLineIsRejected, false);
    const missingLine: unknown = {
      module: NULL_PROTOCOL_SENTINEL,
      classOrInterface: NULL_PROTOCOL_SENTINEL,
      object: NULL_PROTOCOL_SENTINEL,
      singleton: false,
      calltype: "function",
      call: "join",
      parameters: [],
      "return-type": "void",
    };
    const flowWithoutLineNumberIsRejected: unknown = isTestFlow(flow([missingLine]));
    assert.equal(flowWithoutLineNumberIsRejected, false);
    const playwrightFlowWithRecursiveCallIsValid: unknown = isTestFlow(flow([callFixture("root", { recursiveCall: ["root"] })], "playwright"));
    assert.equal(playwrightFlowWithRecursiveCallIsValid, true);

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
    const flowWithUnknownRecursiveTargetIsRejected: unknown = isTestFlow(flow([rootWithUnknownRecursiveTarget]));
    assert.equal(flowWithUnknownRecursiveTargetIsRejected, false);

    const recursiveRoot: FlowCallCandidate = callFixture("root", { recursiveCall: ["root"] });
    const rootWithRecursiveLeaf: FlowCallCandidate = callFixture("root", {
      parameters: [{ name: "source", type: "string", value: recursiveRoot }],
    });
    const flowWithRootRecursiveTargetIsValid: unknown = isTestFlow(flow([rootWithRecursiveLeaf]));
    assert.equal(flowWithRootRecursiveTargetIsValid, true);

    const recursiveLeaf: FlowCallCandidate = callFixture("leaf", { recursiveCall: ["root", "child"] });
    const recursiveChild: FlowCallCandidate = callFixture("child", {
      parameters: [{ name: "source", type: "string", value: recursiveLeaf }],
    });
    const recursiveTree: FlowCallCandidate = callFixture("root", {
      parameters: [{ name: "source", type: "string", value: recursiveChild }],
    });
    const flowWithNestedRecursiveTargetIsValid: unknown = isTestFlow(flow([recursiveTree]));
    assert.equal(flowWithNestedRecursiveTargetIsValid, true);

    const wrongRouteLeaf: FlowCallCandidate = callFixture("leaf", { recursiveCall: ["root", "missing"] });
    const wrongRouteRoot: FlowCallCandidate = callFixture("root", {
      parameters: [{ name: "source", type: "string", value: wrongRouteLeaf }],
    });
    const flowWithIncorrectRecursiveRouteIsRejected: unknown = isTestFlow(flow([wrongRouteRoot]));
    assert.equal(flowWithIncorrectRecursiveRouteIsRejected, false);

    const flowWithEmptyRecursiveRouteIsRejected: unknown = isTestFlow(flow([callFixture("root", { recursiveCall: [] })]));
    assert.equal(flowWithEmptyRecursiveRouteIsRejected, false);
    const flowWithSelfRecursiveRouteIsValid: unknown = isTestFlow(flow([callFixture("root", { recursiveCall: ["root"] })]));
    assert.equal(flowWithSelfRecursiveRouteIsValid, true);
    const legacySubcalls: FlowCallCandidate & { subcalls: readonly unknown[] } = {
      module: NULL_PROTOCOL_SENTINEL,
      classOrInterface: NULL_PROTOCOL_SENTINEL,
      object: NULL_PROTOCOL_SENTINEL,
      singleton: false,
      calltype: "function",
      call: "root",
      line: 1,
      parameters: [],
      "return-type": "void",
      subcalls: [],
    };
    const flowWithLegacySubcallsIsRejected: unknown = isTestFlow(flow([legacySubcalls]));
    assert.equal(flowWithLegacySubcallsIsRejected, false);
    const flowWithOpaqueCallIsRejected: unknown = isTestFlow(flow([{ call: "legacyOpaqueCall" } as FlowCallCandidate]));
    assert.equal(flowWithOpaqueCallIsRejected, false);

    // UNTRUST-ALLOW-NULLISH: This malformed fixture deliberately supplies literal null as the argument payload to verify that the validator rejects an empty parameter type even when its value is a valid JSON null.
    const invalidParameter: FlowCallFixture = { parameters: [{ name: "x", type: "", value: null }] };
    const flowWithEmptyParameterTypeIsRejected: unknown = isTestFlow(flow([callFixture("invalid", invalidParameter)]));
    assert.equal(flowWithEmptyParameterTypeIsRejected, false);
    const parameterMissingSerializedContent: FlowCallCandidate = {
      module: NULL_PROTOCOL_SENTINEL,
      classOrInterface: NULL_PROTOCOL_SENTINEL,
      object: NULL_PROTOCOL_SENTINEL,
      singleton: false,
      calltype: "function",
      call: "missing-value",
      line: 1,
      parameters: [{ name: "x", type: "string" }],
      "return-type": "void",
    };
    const flowWithMissingParameterContentIsRejected: unknown = isTestFlow(flow([parameterMissingSerializedContent]));
    assert.equal(flowWithMissingParameterContentIsRejected, false);
    const flowWithNullTestTypeUsesDefaultAndIsValid: unknown = isTestFlow(flow([], NULL_PROTOCOL_SENTINEL));
    assert.equal(flowWithNullTestTypeUsesDefaultAndIsValid, true);
    const flowWithEmptyNameIsRejected: unknown = isTestFlow({ testname: "", testType: "internalApi", calls: [] });
    assert.equal(flowWithEmptyNameIsRejected, false);
    const flowWithMissingTestTypeIsRejected: unknown = isTestFlow({ testname: "sample", calls: [] });
    assert.equal(flowWithMissingTestTypeIsRejected, false);
    const flowWithUnknownTestTypeIsRejected: unknown = isTestFlow({ testname: "sample", testType: "unknown", calls: [] });
    assert.equal(flowWithUnknownTestTypeIsRejected, false);
  });
}
