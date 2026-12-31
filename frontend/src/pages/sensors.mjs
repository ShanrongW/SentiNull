import { temperature } from '../format.mjs';
import { byId, renderRows, tableCard } from './components.mjs';

export function createPage(container) {
  container.innerHTML = tableCard('temperatures', 'Temperature readings', ['Sensor', 'Temperature']);
  const temperatures = byId('temperatures');
  return ({ sensors }) => renderRows(temperatures, sensors, 'No temperature readings available', (sensor) => [
    sensor.label, temperature(sensor.temperature_celsius),
  ]);
}
