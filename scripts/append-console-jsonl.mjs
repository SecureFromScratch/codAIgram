import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';

const [logFile, source, defaultLevel] = process.argv.slice(2);
if (!logFile || !source || (defaultLevel !== 'INFO' && defaultLevel !== 'WARN' && defaultLevel !== 'ERROR')) {
  throw new Error('Usage: node append-console-jsonl.mjs <log-file> <source> <default-level>');
}

mkdirSync(dirname(logFile), { recursive: true });
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const message of lines) {
  const level = /\b(error|failed|fatal|exception)\b/iu.test(message)
    ? 'ERROR'
    : /\b(warn|warning)\b/iu.test(message)
      ? 'WARN'
      : defaultLevel;
  const record = { timestamp: new Date().toISOString(), level, message, source };
  appendFileSync(logFile, `${JSON.stringify(record)}\n`, 'utf8');
  process.stdout.write(`${JSON.stringify(record)}\n`);
}
