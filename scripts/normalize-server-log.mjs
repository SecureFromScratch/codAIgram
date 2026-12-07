import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const logFile = resolve(process.argv[2] ?? 'logs/server.log');

if (!existsSync(logFile)) {
  process.stdout.write(`No server log found at ${logFile}.\n`);
  process.exit(0);
}

const contents = readFileSync(logFile, 'utf8');
const lines = contents.split(/\r?\n/u).filter((line) => line.length > 0);
const normalized = lines.map((line) => {
  try {
    const value = JSON.parse(line);
    if (
      typeof value === 'object'
      && value !== null
      && typeof value.timestamp === 'string'
      && ['INFO', 'WARN', 'ERROR'].includes(value.level)
      && typeof value.message === 'string'
    ) {
      return line;
    }
  } catch {
    // Preserve non-JSON console output below as a structured record.
  }

  const level = /\b(error|failed|fatal|exception|out of memory)\b/iu.test(line)
    ? 'ERROR'
    : /\b(warn|warning)\b/iu.test(line)
      ? 'WARN'
      : 'INFO';

  return JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message: line,
    source: 'legacy-console',
  });
});

writeFileSync(logFile, normalized.length > 0 ? `${normalized.join('\n')}\n` : '', 'utf8');
process.stdout.write(`Normalized ${lines.length} log lines in ${logFile}.\n`);
