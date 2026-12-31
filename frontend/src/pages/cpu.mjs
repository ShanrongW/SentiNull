import { percent } from '../format.mjs';
import { byId, element, historyCard, meter, metricCard, renderMetric, setText } from './components.mjs';

export function createPage(container) {
  container.innerHTML = `
    <div class="monitor-grid">
      ${metricCard('cpu', 'CPU usage', 'cpu', 'processor')}
      ${historyCard('CPU utilization history', 'cpu')}
    </div>
    <section class="panel detail-panel" aria-labelledby="cores-title">
      <div class="panel-heading"><h2 id="cores-title">Logical CPUs</h2></div>
      <div id="cores" class="cores" role="region" aria-label="Per-core readings" tabindex="0">
        <p class="empty">Waiting for the first sample</p>
      </div>
    </section>`;

  const cores = byId('cores');
  let coreCount;
  return ({ cpu, host }) => {
    renderMetric('cpu', percent(cpu.usage_percent), host.cpu_model ?? 'Model unavailable', cpu.usage_percent);
    const readings = cpu.logical_usage_percent;
    if (coreCount !== readings.length) {
      coreCount = readings.length;
      const content = document.createDocumentFragment();
      if (!coreCount) content.append(element('p', 'CPU readings unavailable', 'empty'));
      readings.forEach((_, index) => {
        const core = element('div', undefined, 'core');
        const name = `CPU ${index}`;
        const progress = element('progress');
        progress.max = 100;
        progress.setAttribute('aria-label', name);
        core.append(element('span', name), element('strong'), progress);
        content.append(core);
      });
      cores.replaceChildren(content);
    }
    readings.forEach((value, index) => {
      const [, label, progress] = cores.children[index].children;
      setText(label, percent(value));
      meter(progress, value);
    });
  };
}
