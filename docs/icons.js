const paths = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  people:
    'M14 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0m4-4a4 4 0 0 1 0 8m1 3q5 0 5 7',
  channels: 'M4 9v6H2V9zm0 0 14-6v18L4 15zm2 7 2 5h3l-1-4m11-8q3 3 0 6',
  database: 'M3 6a9 3.5 0 1 0 18 0A9 3.5 0 1 0 3 6m0 0v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',
  book: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  github:
    'M9 22v-3c-4.5 1-4.5-2-6-2.5M15 22v-3.5c0-1-.3-1.6-.8-2 3.1-.4 6.3-1.6 6.3-7 0-1.5-.5-2.6-1.4-3.6.2-.5.6-1.8-.1-3.8 0 0-1.1-.4-3.9 1.4a13 13 0 0 0-6.2 0C6 1.7 5 2.1 5 2.1c-.7 2-.3 3.3-.1 3.8-.9 1-1.4 2.1-1.4 3.6 0 5.4 3.2 6.6 6.3 7-.5.4-.8 1.2-.8 2',
  external: 'M5 19 19 5M7 5h12v12',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  moon: 'M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  phone: 'M3 4q0-1 1-1h4l2 5-2 2q2 4 6 6l2-2 5 2v4q0 1-1 1C11 22 2 13 3 4Z',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
  repeat: 'm16 2 4 4-4 4m4-4H8q-5 0-5 5m5 11-4-4 4-4m-4 4h12q5 0 5-5',
  reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  chevron: 'm6 9 6 6 6-6',
  close: 'm6 6 12 12M18 6 6 18',
  table: 'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',
  bars: 'M3 21h18M6 17v-6m6 6V3m6 14V8',
  check: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0m-13 0 3 3 5-6',
  percent: 'M5 19 19 5M10 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0m10 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
};

export function svg(tag, attrs = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
}

export function icon(name) {
  const el = svg('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': true });
  el.append(svg('path', { d: paths[name] }));
  return el;
}
