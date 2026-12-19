import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createTelemetry } from '../src/telemetry/history.mjs';
import { snapshot } from './fixture.mjs';

test('charts follow sample order and elapsed time across a wall clock adjustment', () => {
  let elapsed = 0;
  const telemetry = createTelemetry(3, () => elapsed);
  telemetry.record(snapshot('2026-01-01T00:00:05Z'));
  elapsed = 2_000;
  telemetry.record(snapshot('2026-01-01T00:00:01Z'));

  const { history } = telemetry.overview(30);
  assert.equal(history.length, 2);
  assert.deepEqual(history.map((point) => point.elapsed_ms), [0, 2_000]);
  assert.ok(history[1].timestamp < history[0].timestamp);
});

test('polls return only unread history and recover when a cursor is too old', () => {
  const telemetry = createTelemetry(2);
  telemetry.record(snapshot());
  const initial = telemetry.overview(30);
  assert.deepEqual(telemetry.overview(30, initial.cursor).history, []);
  assert.equal(telemetry.overview(30, initial.cursor).snapshot, null);

  telemetry.record(snapshot());
  const delta = telemetry.overview(30, initial.cursor);
  assert.equal(delta.reset, false);
  assert.equal(delta.history.length, 1);

  telemetry.record(snapshot());
  telemetry.record(snapshot());
  const reset = telemetry.overview(30, initial.cursor);
  assert.equal(reset.reset, true);
  assert.equal(reset.history.length, 2);
  assert.equal(reset.history_start, reset.history[0].elapsed_ms);

  const restarted = createTelemetry(2);
  assert.equal(restarted.overview(30, reset.cursor).reset, true);
});
