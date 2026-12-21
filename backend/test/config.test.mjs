import assert from 'node:assert/strict';
import { basename } from 'node:path';
import { test } from 'node:test';

import { readConfig } from '../src/config.mjs';

const wsl = { platform: 'linux', kernel: '6.6.87.2-microsoft-standard-WSL2' };
const linux = { platform: 'linux', kernel: '6.14.0-generic' };

test('WSL defaults to a native Windows host collector', () => {
  const { collector } = readConfig({}, wsl);
  assert.equal(collector.kind, 'windows-host');
  assert.equal(collector.path, 'powershell.exe');
  assert.equal(collector.sampleIntervalMs, 2000);
  const encoded = collector.args.at(-1);
  assert.ok(Buffer.from(encoded, 'base64').toString('utf16le').includes('[Console]::In.ReadLine()'));
});

test('local source and a custom collector retain their existing behavior', () => {
  assert.equal(readConfig({}, linux).collector.kind, 'rust');
  const windows = readConfig({}, { platform: 'win32', kernel: '10.0.26300' }).collector;
  assert.equal(windows.kind, 'rust');
  assert.equal(basename(windows.path), 'sentinel.exe');
  const local = readConfig({ SENTINULL_SOURCE: 'local' }, wsl).collector;
  assert.equal(local.kind, 'rust');
  assert.equal(basename(local.path), 'sentinel');
  const custom = readConfig({ SENTINULL_COLLECTOR: './alternate' }, wsl).collector;
  assert.equal(custom.kind, 'custom');
  assert.equal(basename(custom.path), 'alternate');
  assert.deepEqual(custom.args, ['--json']);
});
