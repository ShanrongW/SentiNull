import { bytes, percent, ratio } from '../format.mjs';
import { historyCard, metricCard, renderMetric } from './components.mjs';

export function createPage(container) {
  container.innerHTML = `
    <div class="monitor-grid">
      <div class="metric-stack">
        ${metricCard('memory', 'RAM usage', 'memory', 'ram')}
        ${metricCard('swap', 'Swap usage', 'memory', 'ram')}
      </div>
      ${historyCard('Memory utilization history', 'memory')}
    </div>`;

  return ({ memory }) => {
    for (const [id, capacity] of [['memory', memory.ram], ['swap', memory.swap]]) {
      const usage = ratio(capacity.used_bytes, capacity.total_bytes);
      const detail = capacity.total_bytes ? `${bytes(capacity.used_bytes)} of ${bytes(capacity.total_bytes)}` : 'Unavailable';
      renderMetric(id, percent(usage), detail, usage);
    }
  };
}
