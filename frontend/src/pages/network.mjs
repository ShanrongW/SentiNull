import { bytes, rate } from '../format.mjs';
import { byId, renderRows, tableCard } from './components.mjs';

export function createPage(container) {
  container.innerHTML = tableCard('interfaces', 'Network interfaces', [
    'Interface', 'Receive rate', 'Send rate', 'Total received', 'Total sent',
  ]);
  const interfaces = byId('interfaces');
  return ({ network }) => renderRows(interfaces, network, 'No network interfaces detected', (item) => [
    item.wifi ? `${item.name} (Wi-Fi)` : item.name,
    rate(item.received_bytes_per_second), rate(item.transmitted_bytes_per_second),
    bytes(item.received_bytes), bytes(item.transmitted_bytes),
  ]);
}
