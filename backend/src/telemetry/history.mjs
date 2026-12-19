import { randomUUID } from 'node:crypto';

const STALE_AFTER_MS = 10_000;

export function createTelemetry(capacity, clock = () => performance.now()) {
  const stream = randomUUID();
  const startedAt = clock();
  const points = new Array(capacity);
  let size = 0;
  let sequence = 0;
  let snapshot = null;
  let latest = null;
  let phase = 'starting';

  function record(sample) {
    const ram = sample.memory.ram;
    latest = {
      timestamp: Date.parse(sample.collected_at),
      elapsed_ms: clock() - startedAt,
      cpu: sample.cpu.usage_percent,
      memory: ram.total_bytes > 0 ? 100 * ram.used_bytes / ram.total_bytes : null,
      gpu: sample.gpus[0]?.usage_percent ?? null,
    };
    snapshot = sample;
    points[sequence % capacity] = latest;
    sequence += 1;
    size = Math.min(size + 1, capacity);
    phase = 'running';
  }

  function status() {
    if (phase === 'retrying' || phase === 'stopped') return snapshot ? 'stale' : 'offline';
    if (!latest) return 'starting';
    return clock() - startedAt - latest.elapsed_ms > STALE_AFTER_MS ? 'stale' : 'live';
  }

  function overview(windowSeconds, after) {
    const prefix = `${stream}:`;
    const suffix = after?.startsWith(prefix) ? after.slice(prefix.length) : '';
    const seen = /^\d+$/.test(suffix) ? Number(suffix) : NaN;
    const reset = !(Number.isSafeInteger(seen) && seen >= sequence - size && seen <= sequence);
    const history = [];
    let historyStart = null;

    if (latest) {
      const oldest = points[(sequence - size) % capacity];
      historyStart = Math.max(oldest.elapsed_ms, latest.elapsed_ms - windowSeconds * 1000);
      const boundary = reset ? sequence - size : seen;
      for (let index = sequence - 1; index >= boundary; index -= 1) {
        const point = points[index % capacity];
        if (point.elapsed_ms < historyStart) break;
        history.push(point);
      }
      history.reverse();
    }

    return {
      status: status(),
      snapshot: reset || seen < sequence ? snapshot : null,
      history,
      history_start: historyStart,
      cursor: `${prefix}${sequence}`,
      reset,
    };
  }

  return {
    record,
    status,
    overview,
    setPhase(next) {
      phase = next;
    },
  };
}
