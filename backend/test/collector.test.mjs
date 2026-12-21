import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

import { startCollector } from '../src/telemetry/collector.mjs';
import { createTelemetry } from '../src/telemetry/history.mjs';
import { snapshot } from './fixture.mjs';

const skip = process.platform === 'win32' && 'fixture uses a POSIX shell';

async function startFixture(t, first, subsequent) {
  const directory = await mkdtemp(join(tmpdir(), 'sentinull-collector-'));
  const path = join(directory, 'collector');
  await writeFile(path + '.first', first.map((sample) => JSON.stringify(sample) + '\n').join(''));
  await writeFile(path + '.next', JSON.stringify(subsequent) + '\n');
  await writeFile(path, `#!/bin/sh
if [ -f "$0.started" ]; then
  cat "$0.next"
else
  : > "$0.started"
  cat "$0.first"
fi
exec sleep 30
`, { mode: 0o700 });

  const telemetry = createTelemetry(10);
  const stop = startCollector(path, telemetry, { sampleTimeoutMs: 200, retryDelayMs: 20 });
  t.after(async () => {
    stop();
    await rm(directory, { recursive: true, force: true });
  });
  return telemetry;
}

async function waitFor(read) {
  const deadline = performance.now() + 1_500;
  let value;
  do {
    value = await read();
    if (value) return value;
    await delay(10);
  } while (performance.now() < deadline);
  return value;
}

test('a running collector that stops sending telemetry is replaced', { skip }, async (t) => {
  const first = snapshot();
  const next = snapshot('2026-01-01T00:00:02Z');
  const telemetry = await startFixture(t, [first], next);
  assert.ok(await waitFor(() => telemetry.overview(30).history.length === 1), 'first sample never arrived');
  assert.equal(await waitFor(() => telemetry.overview(30).snapshot?.collected_at === next.collected_at), true,
    'collector never recovered after its first sample');
  assert.equal(telemetry.status(), 'live');
});

test('a collector that stalls before its first sample is replaced', { skip }, async (t) => {
  const telemetry = await startFixture(t, [], snapshot());
  assert.equal(telemetry.status(), 'starting');
  assert.ok(await waitFor(() => telemetry.overview(30).snapshot), 'collector never recovered after startup stalled');
  assert.equal(telemetry.status(), 'live');
});

test('rejects an incomplete snapshot and keeps the last valid reading', { skip }, async (t) => {
  const first = snapshot();
  const invalid = snapshot('2026-01-01T00:00:01Z');
  delete invalid.memory.swap;
  const telemetry = await startFixture(t, [first, invalid], first);
  assert.ok(await waitFor(() => telemetry.overview(30).history.length > 0), 'first sample never arrived');
  assert.equal(telemetry.overview(30).snapshot.collected_at, first.collected_at);
  assert.ok(telemetry.overview(30).snapshot.memory.swap);
});

test('stopping the backend collector also stops its probes', { skip }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'sentinull-probe-'));
  const path = join(directory, 'collector');
  const heartbeat = path + '.heartbeat';
  await writeFile(path, `#!/bin/sh
(while :; do printf '.' >> "$0.heartbeat"; sleep 0.05; done) &
printf '%s' "$!" > "$0.pid"
exec sleep 30
`, { mode: 0o700 });
  const stop = startCollector(path, createTelemetry(1));
  t.after(async () => {
    stop();
    const pid = Number(await readFile(path + '.pid', 'utf8').catch(() => ''));
    if (pid > 0) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    }
    await rm(directory, { recursive: true, force: true });
  });
  assert.ok(await waitFor(async () => {
    const data = await readFile(heartbeat).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    return data?.length > 0;
  }), 'probe never started');
  stop();
  await delay(100);
  const stoppedAt = (await readFile(heartbeat)).length;
  await delay(150);
  assert.equal((await readFile(heartbeat)).length, stoppedAt, 'a collector probe kept running after shutdown');
});

test('a request-driven collector waits for each response and stops on EOF', { skip }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'sentinull-on-demand-'));
  const path = join(directory, 'collector');
  const requests = path + '.requests';
  const closed = path + '.closed';
  await writeFile(path + '.sample', JSON.stringify(snapshot()) + '\n');
  await writeFile(path, `#!/bin/sh
while IFS= read -r request; do
  printf '.' >> "$0.requests"
  while [ ! -f "$0.ready" ]; do sleep 0.02; done
  cat "$0.sample"
done
printf 'closed' > "$0.closed"
`, { mode: 0o700 });

  const telemetry = createTelemetry(10);
  const stop = startCollector(path, telemetry, { args: [], sampleIntervalMs: 25 });
  t.after(async () => {
    stop();
    await rm(directory, { recursive: true, force: true });
  });
  const length = async (file) => {
    try {
      return (await readFile(file)).length;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return 0;
    }
  };

  assert.ok(await waitFor(() => length(requests)));
  await delay(100);
  assert.equal(await length(requests), 1);
  assert.equal(telemetry.overview(30).history.length, 0);
  await writeFile(path + '.ready', '');
  assert.ok(await waitFor(() => telemetry.overview(30).history.length >= 2));
  stop();
  assert.ok(await waitFor(() => length(closed)), 'collector should receive EOF on shutdown');
});
