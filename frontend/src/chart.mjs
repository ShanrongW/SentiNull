import { percent, time, uptime } from './format.mjs';

export function createChart(canvas, empty, { key, label, color }) {
  const context = canvas.getContext('2d');
  let points = [];
  let windowSeconds = 300;

  function draw() {
    const { width, height } = canvas.getBoundingClientRect();
    const scale = window.devicePixelRatio || 1;
    if (width < 80 || height < 70) return;

    const pixelWidth = Math.round(width * scale);
    const pixelHeight = Math.round(height * scale);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    context.font = '11px monospace';
    context.lineWidth = 1;

    const left = 38;
    const right = width - 8;
    const top = 11;
    const bottom = height - 27;
    const y = (value) => bottom - (bottom - top) * Math.min(100, Math.max(0, value)) / 100;

    context.fillStyle = '#a2aabd';
    context.strokeStyle = '#2b303d';
    context.textBaseline = 'middle';
    for (const value of [100, 75, 50, 25, 0]) {
      const row = y(value);
      context.textAlign = 'right';
      context.fillText(`${value}%`, left - 8, row);
      context.beginPath();
      context.moveTo(left, row);
      context.lineTo(right, row);
      context.stroke();
    }

    const hasValues = points.some((point) => Number.isFinite(point[key]));
    empty.hidden = hasValues;
    if (!hasValues) {
      empty.textContent = points.length ? 'No utilization readings available' : 'Waiting for samples';
      canvas.setAttribute('aria-label', `${label} utilization history. ${empty.textContent}.`);
    }
    if (!points.length) return;

    const latest = points.at(-1);
    const duration = Math.max(30_000, latest.elapsed_ms - points[0].elapsed_ms);
    const span = Math.min(windowSeconds * 1000, duration);
    const start = latest.elapsed_ms - span;
    const x = (elapsed) => left + (right - left) * (elapsed - start) / span;

    context.textBaseline = 'top';
    context.textAlign = 'left';
    context.fillText(`${uptime(Math.round(span / 1000))} ago`, left, bottom + 9);
    context.textAlign = 'right';
    context.fillText(time(latest.timestamp), right, bottom + 9);

    if (hasValues) {
      const value = Number.isFinite(latest[key]) ? percent(latest[key]) : 'unavailable';
      canvas.setAttribute('aria-label', `${label} utilization history. Latest reading ${value}.`);
    }

    let previous = null;
    context.beginPath();
    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = 2;

    for (const point of points) {
      if (!Number.isFinite(point[key])) {
        previous = null;
        continue;
      }
      const px = x(point.elapsed_ms);
      const py = y(point[key]);
      if (previous === null || point.elapsed_ms - previous > 10_000) {
        context.moveTo(px, py);
        context.fillRect(px - 1.5, py - 1.5, 3, 3);
      } else {
        context.lineTo(px, py);
      }
      previous = point.elapsed_ms;
    }
    context.stroke();
  }

  new ResizeObserver(draw).observe(canvas);
  return {
    show(history, seconds) {
      points = history;
      windowSeconds = seconds;
      draw();
    },
  };
}
