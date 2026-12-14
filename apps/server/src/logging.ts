import fs from 'node:fs';
import path from 'node:path';
import { Writable } from 'node:stream';

const KEEP_LOG_FILES = 14;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** One file per day (iadult-YYYY-MM-DD.log), older than KEEP_LOG_FILES days removed at start. */
export function createLogStream(
  logDir: string,
  echoToConsole: boolean,
  now = new Date(),
): Writable {
  fs.mkdirSync(logDir, { recursive: true });
  const name = `iadult-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.log`;
  const file = fs.createWriteStream(path.join(logDir, name), { flags: 'a' });
  const logs = fs
    .readdirSync(logDir)
    .filter((f) => /^iadult-\d{4}-\d{2}-\d{2}\.log$/.test(f))
    .sort();
  for (const old of logs.slice(0, Math.max(0, logs.length - KEEP_LOG_FILES))) {
    try {
      fs.unlinkSync(path.join(logDir, old));
    } catch {
      // Still open elsewhere: leave it.
    }
  }
  return new Writable({
    write(chunk: Buffer, _enc, cb) {
      if (echoToConsole) process.stdout.write(chunk);
      file.write(chunk, cb);
    },
    final(cb) {
      file.end(cb);
    },
  });
}
