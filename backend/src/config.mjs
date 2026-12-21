import { readFileSync } from 'node:fs';
import { release } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function collectorConfig(env, platform, kernel) {
  if (env.SENTINULL_COLLECTOR) {
    return { kind: 'custom', path: resolve(env.SENTINULL_COLLECTOR), args: ['--json'] };
  }
  const source = env.SENTINULL_SOURCE ?? 'auto';
  if (source !== 'auto' && source !== 'local') {
    throw new Error('SENTINULL_SOURCE must be auto or local');
  }
  const isWsl = platform === 'linux' && (env.WSL_DISTRO_NAME || /microsoft|wsl/i.test(kernel));
  if (isWsl && source === 'auto') {
    const script = readFileSync(new URL('../../scripts/windows/collect.ps1', import.meta.url), 'utf8');
    return {
      kind: 'windows-host',
      path: 'powershell.exe',
      args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      sampleIntervalMs: 2000,
    };
  }

  const binary = platform === 'win32' ? 'sentinel.exe' : 'sentinel';
  return {
    kind: 'rust',
    path: fileURLToPath(new URL(`../../sentinel/target/release/${binary}`, import.meta.url)),
    args: ['--json'],
  };
}

function integerSetting(env, name, fallback, minimum, maximum) {
  const raw = env[name];
  if (raw === undefined) return fallback;
  const value = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer from ${minimum} to ${maximum}`);
  }
  return value;
}

export function readConfig(env = process.env, { platform = process.platform, kernel = release() } = {}) {
  return {
    host: '127.0.0.1',
    port: integerSetting(env, 'PORT', 3000, 1, 65535),
    historySize: integerSetting(env, 'SENTINULL_HISTORY_SIZE', 1800, 1, 10000),
    collector: collectorConfig(env, platform, kernel),
    frontendPath: fileURLToPath(new URL('../../frontend/', import.meta.url)),
  };
}
