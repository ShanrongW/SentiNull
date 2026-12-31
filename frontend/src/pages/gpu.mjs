import { bytes, percent, temperature } from '../format.mjs';
import { byId, historyCard, metricCard, renderMetric, renderRows, tableCard } from './components.mjs';

export function createPage(container) {
  container.innerHTML = `
    <div class="monitor-grid">
      ${metricCard('gpu', 'Primary GPU usage', 'gpu', 'adapter')}
      ${historyCard('Primary GPU utilization history', 'gpu')}
    </div>
    ${tableCard('adapters', 'Graphics adapters', ['Adapter', 'Utilization', 'VRAM used', 'VRAM capacity', 'Temperature'])}`;

  const adapters = byId('adapters');
  return ({ gpus }) => {
    const primary = gpus[0];
    renderMetric('gpu', percent(primary?.usage_percent), primary?.name ?? 'No GPU detected', primary?.usage_percent);
    renderRows(adapters, gpus, 'No graphics adapters detected', (gpu) => [
      gpu.name, percent(gpu.usage_percent), bytes(gpu.memory_used), bytes(gpu.memory_total),
      temperature(gpu.temperature_celsius),
    ]);
  };
}
