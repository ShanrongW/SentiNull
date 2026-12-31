import { time } from './format.mjs';
import { dashboardPage } from './routes.mjs';

const POLL_INTERVAL_MS = 2000;
const labels = {
  starting: 'Connecting',
  ready: 'Inventory loaded',
  live: 'Live',
  stale: 'Data is stale',
  offline: 'Collector offline',
  disconnected: 'Dashboard disconnected',
  paused: 'Paused',
};

const page = dashboardPage(window.location.pathname);
const { createPage } = await import(`./pages/${page.id}.mjs`);
const render = createPage(document.getElementById('page-content'));

const status = document.getElementById('status');
const pause = document.getElementById('pause');
const pauseLabel = document.getElementById('pause-label');
const range = document.getElementById('range');
const lastSampleTime = document.getElementById('last-sample');
const chart = page.history
  ? (await import('./chart.mjs')).createChart(document.getElementById('history'), document.getElementById('chart-empty'), page.history)
  : null;
let paused = false;
let request = null;
let timer;
let lastSample;
let cursor;
let points = [];

document.title = `${page.title} · SentiNull`;
document.getElementById('page-title').textContent = page.title;
document.getElementById('cadence').hidden = !page.live;
lastSampleTime.hidden = !page.live;
pause.hidden = !page.live;
for (const link of document.querySelectorAll('nav a')) {
  if (dashboardPage(link.pathname) === page) link.setAttribute('aria-current', 'page');
}

function showStatus(state) {
  if (status.dataset.state === state) return;
  status.dataset.state = state;
  status.textContent = labels[state];
}

function stopPolling() {
  clearTimeout(timer);
  request?.abort();
  request = null;
}

function updateChart(update, windowSeconds) {
  if (update.reset) {
    points = update.history;
  } else if (update.history.length) {
    points.push(...update.history);
    let expired = 0;
    while (points[expired]?.elapsed_ms < update.history_start) expired += 1;
    if (expired) points.splice(0, expired);
  }
  if (update.reset || update.history.length) chart.show(points, windowSeconds);
}

async function refresh() {
  stopPolling();
  if (paused || document.hidden || (!page.live && lastSample)) return;
  const controller = new AbortController();
  request = controller;
  const windowSeconds = Number(range?.value ?? 30);
  const query = new URLSearchParams({ window: String(windowSeconds) });
  if (cursor) query.set('after', cursor);

  try {
    const response = await fetch(`/api/v1/overview?${query}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const update = await response.json();
    if (request !== controller) return;

    showStatus(update.status);
    if (update.snapshot && update.cursor !== lastSample) {
      render(update.snapshot);
      const name = update.snapshot.host.name ?? 'Local machine';
      const heading = document.getElementById('heading-host');
      const sidebar = document.getElementById('sidebar-host');
      if (heading.textContent !== name) heading.textContent = name;
      if (sidebar.textContent !== name) sidebar.textContent = name;
      lastSample = update.cursor;
      if (page.live) {
        lastSampleTime.textContent = `Last sample ${time(update.snapshot.collected_at)}`;
      } else {
        showStatus('ready');
      }
    }
    if (chart) updateChart(update, windowSeconds);
    cursor = update.cursor;
  } catch {
    if (request === controller) showStatus('disconnected');
  } finally {
    if (request === controller) {
      request = null;
      if (page.live || !lastSample) timer = setTimeout(refresh, POLL_INTERVAL_MS);
    }
  }
}

if (page.live) {
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.setAttribute('aria-pressed', String(paused));
    pauseLabel.textContent = paused ? 'Resume' : 'Pause';
    if (range) range.disabled = paused;
    if (paused) {
      stopPolling();
      showStatus('paused');
    } else {
      showStatus('starting');
      refresh();
    }
  });
}

range?.addEventListener('change', () => {
  cursor = undefined;
  refresh();
});
document.addEventListener('visibilitychange', refresh);
refresh();
