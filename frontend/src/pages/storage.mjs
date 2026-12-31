import { bytes, percent, ratio } from '../format.mjs';
import { byId, renderRows, tableCard } from './components.mjs';

export function createPage(container) {
  container.innerHTML = tableCard('volumes', 'Mounted volumes', ['Mount point', 'Used', 'Capacity', 'Utilization']);
  const volumes = byId('volumes');
  return ({ storage }) => renderRows(volumes, storage, 'No storage volumes detected', ({ mount, capacity }) => [
    mount, bytes(capacity.used_bytes), bytes(capacity.total_bytes), percent(ratio(capacity.used_bytes, capacity.total_bytes)),
  ]);
}
