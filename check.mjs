import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
const child = spawn(process.execPath, ['picker.mjs']);
const lines = createInterface({ input: child.stdout });
try {
  for (const [method, params] of [['run', {}], ['pick', { path: 'not-an-app' }], ['pick', { args: ['--test'] }]]) {
    const response = once(lines, 'line', { signal: AbortSignal.timeout(3000) });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) + '\n');
    const [line] = await response;
    assert.equal(JSON.parse(line).error.code, -32602);
  }
  console.log('OK: no arbitrary method, path or arguments');
} finally { child.stdin.end(); }
