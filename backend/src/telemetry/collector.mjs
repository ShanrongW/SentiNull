import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

import { parseSnapshot } from './snapshot.mjs';

const FORCE_STOP_AFTER_MS = 2000;
const HAS_PROCESS_GROUPS = process.platform !== 'win32';

export function startCollector(path, telemetry, {
  args = ['--json'], sampleIntervalMs, sampleTimeoutMs = 10_000, retryDelayMs = 5000,
} = {}) {
  let stopChild;
  let retry;
  let stopped = false;

  function launch() {
    const child = spawn(path, args, {
      stdio: [sampleIntervalMs ? 'pipe' : 'ignore', 'pipe', 'inherit'],
      detached: HAS_PROCESS_GROUPS,
      windowsHide: true,
    });
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    let stopping = false;
    let forceStop;
    let nextRequestAt;
    let nextRequest;

    function requestSample() {
      if (stopping) return;
      nextRequestAt = performance.now() + sampleIntervalMs;
      child.stdin.write('\n');
    }

    function signalCollector(signal) {
      if (!HAS_PROCESS_GROUPS || !child.pid) return child.kill(signal);
      try {
        return process.kill(-child.pid, signal);
      } catch (error) {
        if (error.code !== 'ESRCH') console.error(`Collector signal error: ${error.message}`);
        return false;
      }
    }

    function terminate() {
      if (stopping) return;
      stopping = true;
      clearTimeout(watchdog);
      clearTimeout(nextRequest);
      lines.close();
      child.stdout.destroy();
      if (sampleIntervalMs) {
        child.stdin.end();
        forceStop = setTimeout(() => signalCollector('SIGKILL'), FORCE_STOP_AFTER_MS);
      } else if (signalCollector('SIGTERM')) {
        forceStop = setTimeout(() => signalCollector('SIGKILL'), FORCE_STOP_AFTER_MS);
      }
    }

    function restart(reason) {
      console.error(reason);
      telemetry.setPhase('retrying');
      terminate();
    }

    const watchdog = setTimeout(() => restart('Collector stopped reporting samples'), sampleTimeoutMs);
    stopChild = terminate;
    if (sampleIntervalMs) {
      child.once('spawn', requestSample);
      child.stdin.on('error', (error) => {
        if (!stopping) restart(`Collector input error: ${error.message}`);
      });
    }
    lines.on('error', (error) => restart(`Collector stream error: ${error.message}`));
    lines.on('line', (line) => {
      if (stopping) return;
      try {
        telemetry.record(parseSnapshot(line));
        watchdog.refresh();
        if (sampleIntervalMs) {
          nextRequest = setTimeout(requestSample, Math.max(0, nextRequestAt - performance.now()));
        }
      } catch (error) {
        restart(`Collector output error: ${error.message}`);
      }
    });
    child.on('error', (error) => {
      console.error(`Collector process error at ${path}: ${error.message}`);
    });
    child.once('close', (code, signal) => {
      clearTimeout(watchdog);
      clearTimeout(forceStop);
      clearTimeout(nextRequest);
      if (HAS_PROCESS_GROUPS && child.pid) signalCollector('SIGKILL');
      lines.close();
      stopChild = undefined;
      if (stopped) return;

      telemetry.setPhase('retrying');
      console.error(`Collector exited (${signal ?? code ?? 'start failed'}). Retrying in ${retryDelayMs / 1000} seconds.`);
      retry = setTimeout(launch, retryDelayMs);
    });
  }

  launch();
  return function stop() {
    stopped = true;
    clearTimeout(retry);
    telemetry.setPhase('stopped');
    stopChild?.();
  };
}
