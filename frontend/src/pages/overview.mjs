import { bytes } from '../format.mjs';
import { byId, element, renderRows, tableCard, text } from './components.mjs';

function inventoryCard({ id, title, accent, icon, href }) {
  return `<a class="panel inventory-card ${accent}" href="${href}">
    <div class="metric-label"><span class="metric-icon ${icon}" aria-hidden="true"></span><h2>${title}</h2></div>
    <div class="inventory-value" id="${id}-value">Waiting for system information</div>
  </a>`;
}

export function createPage(container) {
  container.innerHTML = `
    <div class="inventory-grid">
      ${inventoryCard({ id: 'processor', title: 'Processor', accent: 'cpu', icon: 'processor', href: '/cpu' })}
      ${inventoryCard({ id: 'graphics', title: 'Graphics', accent: 'gpu', icon: 'adapter', href: '/gpu' })}
      ${inventoryCard({ id: 'installed-memory', title: 'System memory', accent: 'memory', icon: 'ram', href: '/memory' })}
    </div>
    <div class="inventory-details">
      <section class="panel host-panel" aria-labelledby="host-heading">
        <div class="panel-heading"><h2 id="host-heading">Host information</h2></div>
        <dl>
          <div><dt>Hostname</dt><dd id="host-name">—</dd></div>
          <div><dt>Operating system</dt><dd id="host-os">—</dd></div>
          <div><dt>Kernel</dt><dd id="host-kernel">—</dd></div>
          <div><dt>Architecture</dt><dd id="host-architecture">—</dd></div>
        </dl>
      </section>
      ${tableCard('volume-capacities', 'Storage capacities', ['Mount point', 'Capacity'])}
    </div>`;

  const processor = byId('processor-value');
  const graphics = byId('graphics-value');
  const volumes = byId('volume-capacities');

  return ({ host, gpus, memory, storage }) => {
    const topology = [];
    if (host.physical_cores !== null) topology.push(`${host.physical_cores} physical cores`);
    topology.push(`${host.logical_cpus} logical CPUs`);
    processor.replaceChildren(
      element('strong', host.cpu_model ?? 'Processor model unavailable'),
      element('p', topology.join(' · ')),
    );

    if (!gpus.length) {
      graphics.replaceChildren(element('strong', 'No graphics adapters detected'));
    } else {
      const devices = document.createDocumentFragment();
      for (const gpu of gpus) {
        const device = element('div', undefined, 'inventory-device');
        device.append(element('strong', gpu.name));
        if (gpu.memory_total !== null) device.append(element('p', `${bytes(gpu.memory_total)} VRAM`));
        devices.append(device);
      }
      graphics.replaceChildren(devices);
    }

    const ram = memory.ram.total_bytes;
    byId('installed-memory-value').replaceChildren(
      element('strong', ram ? bytes(ram) : 'Capacity unavailable'),
      element('p', 'Total RAM'),
    );
    text('host-name', host.name);
    text('host-os', host.os);
    text('host-kernel', host.kernel);
    text('host-architecture', host.architecture);
    renderRows(volumes, storage, 'No storage volumes detected', ({ mount, capacity }) => [
      mount, bytes(capacity.total_bytes),
    ]);
  };
}
