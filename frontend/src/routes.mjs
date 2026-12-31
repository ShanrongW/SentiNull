const pages = new Map([
  ['/', { id: 'overview', title: 'System overview', live: false }],
  ['/cpu', { id: 'cpu', title: 'CPU', live: true, history: { key: 'cpu', label: 'CPU', color: '#70e4c3' } }],
  ['/gpu', { id: 'gpu', title: 'GPU', live: true, history: { key: 'gpu', label: 'Primary GPU', color: '#f1bf77' } }],
  ['/memory', { id: 'memory', title: 'Memory', live: true, history: { key: 'memory', label: 'Memory', color: '#b7a1ff' } }],
  ['/storage', { id: 'storage', title: 'Storage', live: true }],
  ['/network', { id: 'network', title: 'Network', live: true }],
  ['/sensors', { id: 'sensors', title: 'Temperature sensors', live: true }],
]);

export function dashboardPage(pathname) {
  const path = pathname === '/index.html' ? '/' : pathname.replace(/\/$/, '') || '/';
  return pages.get(path);
}
