# Code Flow Investigation

Use this workflow when explaining or debugging why data, requests, events, or UI state do or do not reach a destination.

## Required approach

1. Trace the executed path from the observed entry point through each boundary to the final consumer. Read the actual call sites and arguments; do not infer behavior from a helper in isolation.
2. Verify relevant runtime inputs and outputs. For filesystem discovery, inspect the real directories and configuration files. For network or bridge flows, log request identity and parameters at the sender and response payload/count at the receiver.
3. If an executed stage does not expose enough information to establish what happened, add focused, privacy-safe diagnostics at that stage, run the path again, and use those diagnostics as evidence. Include counts and meaningful identifiers; avoid secrets and unnecessarily dumping user data.
4. Distinguish verified facts from hypotheses. Do not present a hypothesis as an explanation. If you cannot reproduce, say exactly which runtime evidence is unavailable and add instrumentation before drawing a conclusion.
5. When code is changed to improve observability, include the relevant log output or test proving the stage and data were observed.
6. Keep diagnostics useful in normal operation: use the project logger, structured fields where available, and appropriate levels. Do not leave noisy temporary logging behind; retain focused logs that help diagnose the flow in future.

## Report format

State the traced path, each verified transformation/filter, the concrete evidence, and the cause supported by that evidence. If evidence is incomplete, identify the missing observation and instrument it.

