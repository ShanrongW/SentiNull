export function snapshot(collected_at = '2026-01-01T00:00:00Z') {
  return {
    schema_version: 1, collected_at, uptime_seconds: 1,
    host: {
      name: 'test-host', os: null, kernel: null, architecture: 'x86_64',
      cpu_model: null, cpu_vendor: null, physical_cores: 1, logical_cpus: 1,
    },
    cpu: { usage_percent: 10, logical_usage_percent: [10] },
    memory: {
      ram: { used_bytes: 250, total_bytes: 1000 },
      swap: { used_bytes: 0, total_bytes: 0 },
    },
    storage: [], network: [], gpus: [], sensors: [],
  };
}
