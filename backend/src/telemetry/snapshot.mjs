const text = (value) => typeof value === 'string';
const count = (value) => Number.isInteger(value) && value >= 0;
const rate = (value) => Number.isFinite(value) && value >= 0;
const nullable = (check) => (value) => value === null || check(value);
const list = (check) => (value) => Array.isArray(value) && value.every(check);

function record(fields) {
  const validators = Object.entries(fields);
  return (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
    && validators.every(([key, check]) => check(value[key]));
}

const capacity = record({ used_bytes: count, total_bytes: count });
const snapshotFields = Object.entries({
  schema_version: (value) => value === 1,
  collected_at: (value) => text(value) && Number.isFinite(Date.parse(value)),
  uptime_seconds: count,
  host: record({
    name: nullable(text),
    os: nullable(text),
    kernel: nullable(text),
    architecture: text,
    cpu_model: nullable(text),
    cpu_vendor: nullable(text),
    physical_cores: nullable(count),
    logical_cpus: count,
  }),
  cpu: record({ usage_percent: nullable(rate), logical_usage_percent: list(nullable(rate)) }),
  memory: record({ ram: capacity, swap: capacity }),
  storage: list(record({ mount: text, capacity })),
  network: list(record({
    name: text,
    wifi: (value) => typeof value === 'boolean',
    received_bytes: count,
    transmitted_bytes: count,
    received_bytes_per_second: rate,
    transmitted_bytes_per_second: rate,
  })),
  gpus: list(record({
    name: text,
    usage_percent: nullable(rate),
    memory_used: nullable(count),
    memory_total: nullable(count),
    temperature_celsius: nullable(Number.isFinite),
  })),
  sensors: list(record({ label: text, temperature_celsius: Number.isFinite })),
});

export function parseSnapshot(line) {
  const sample = JSON.parse(line);
  for (const [name, check] of snapshotFields) {
    if (!check(sample?.[name])) throw new Error(`Invalid snapshot field: ${name}`);
  }
  return sample;
}
