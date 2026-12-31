export const byId = (id) => document.getElementById(id);

export function setText(node, value) {
  const next = String(value ?? '—');
  if (node.textContent !== next) node.textContent = next;
}

export function text(id, value) {
  setText(byId(id), value);
}

export function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

export function meter(node, value) {
  const available = Number.isFinite(value);
  node.hidden = !available;
  if (available && node.value !== value) node.value = value;
}

export function metricCard(id, title, accent, icon) {
  return `<article class="panel metric ${accent}">
    <div class="metric-label"><span class="metric-icon ${icon}" aria-hidden="true"></span><h2>${title}</h2></div>
    <strong class="metric-value" id="${id}-value">—</strong>
    <div class="metric-detail" id="${id}-detail"></div>
    <progress id="${id}-meter" aria-label="${title}" max="100" value="0" hidden></progress>
  </article>`;
}

export function renderMetric(id, value, detail, usage) {
  text(`${id}-value`, value);
  const description = byId(`${id}-detail`);
  setText(description, detail);
  description.title = detail;
  meter(byId(`${id}-meter`), usage);
}

export function historyCard(title, id) {
  return `<section class="panel chart-panel ${id}" aria-labelledby="history-heading">
    <div class="panel-heading">
      <h2 id="history-heading">${title}</h2>
      <label class="range-label">
        <span class="sr-only">History time range</span>
        <select id="range">
          <option value="60">Last minute</option>
          <option value="300" selected>Last 5 minutes</option>
          <option value="900">Last 15 minutes</option>
        </select>
      </label>
    </div>
    <div class="chart">
      <canvas id="history" role="img" aria-label="${title}. Waiting for samples."></canvas>
      <p id="chart-empty" class="chart-empty">Waiting for samples</p>
    </div>
  </section>`;
}

export function tableCard(id, title, columns) {
  return `<section class="panel table-panel" aria-labelledby="${id}-title" tabindex="0">
    <div class="panel-heading"><h2 id="${id}-title">${title}</h2></div>
    <table><thead><tr>${columns.map((column) => `<th scope="col">${column}</th>`).join('')}</tr></thead>
      <tbody id="${id}"><tr><td colspan="${columns.length}">Waiting for the first sample</td></tr></tbody>
    </table>
  </section>`;
}

export function renderRows(body, items, emptyText, getCells) {
  const hasPlaceholder = body.rows[0]?.cells[0]?.colSpan > 1;
  if (!items.length) {
    if (!hasPlaceholder) body.replaceChildren();
    const cell = body.rows[0]?.cells[0] ?? body.insertRow().insertCell();
    cell.colSpan = body.previousElementSibling.rows[0].cells.length;
    setText(cell, emptyText);
    return;
  }
  if (hasPlaceholder) body.deleteRow(0);
  while (body.rows.length > items.length) body.deleteRow(-1);
  items.forEach((item, index) => {
    const row = body.rows[index] ?? body.insertRow();
    getCells(item).forEach((value, column) => setText(row.cells[column] ?? row.insertCell(), value));
  });
}
