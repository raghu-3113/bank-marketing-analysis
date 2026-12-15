import { svg, icon } from './icons.js';
import { ratio } from './analysis.js';

export const number = (value) => value.toLocaleString('en-US');
export const pct = (value, digits = 1) => (value == null ? '—' : (value * 100).toFixed(digits) + '%');
export function node(tag, text = '', className = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = className;
  return el;
}

function spark(values) {
  const chart = svg('svg', { viewBox: '0 0 94 36', class: 'spark', 'aria-hidden': 'true' });
  const defined = values.filter((v) => v !== null);
  const min = Math.min(...defined),
    span = Math.max(...defined) - min;
  let points = [];
  function draw() {
    if (points.length > 1) {
      const first = points[0][0],
        last = points.at(-1)[0];
      const d = 'M' + points.join(' L');
      chart.append(
        svg('path', { d: d + ' L' + last + ' 35 H' + first + ' Z', fill: 'currentColor', opacity: 0.1 }),
        svg('path', {
          d,
          stroke: 'currentColor',
          'stroke-width': 2,
          fill: 'none',
          'stroke-linejoin': 'round',
        }),
      );
    } else if (points.length) {
      chart.append(svg('circle', { cx: points[0][0], cy: points[0][1], r: 2, fill: 'currentColor' }));
    }
    points = [];
  }
  values.forEach((v, i) => {
    if (v === null) draw();
    else points.push([2 + i * 10, span ? 30 - (26 * (v - min)) / span : 18]);
  });
  draw();
  return chart;
}

export function metrics(target, sample, quality) {
  const { records, subscriptions, contacts, groups } = sample;
  const cards = quality
    ? [
        ['database', 'Source records', number(quality.original)],
        ['repeat', 'Duplicates', number(quality.duplicates)],
        ['check', 'Analyzed records', number(quality.clean)],
        ['people', 'With unknowns', number(quality.unknownRows)],
      ]
    : [
        ['people', 'Campaign records', number(records), (r) => r.records],
        ['check', 'Subscriptions', number(subscriptions), (r) => r.subscriptions],
        ['percent', 'Conversion rate', pct(ratio(subscriptions, records), 2), (r) => r.rate],
        [
          'phone',
          'Avg. contacts',
          records ? (contacts / records).toFixed(2) : '—',
          (r) => ratio(r.contacts, r.records),
        ],
      ];
  target.replaceChildren(
    ...cards.map(([symbol, label, value, extract]) => {
      const article = node('article', '', 'panel metric');
      const heading = node('div', '', 'metric-label');
      const tile = node('span', '', 'tile');
      tile.append(icon(symbol));
      heading.append(tile, node('span', label));
      const row = node('div', '', 'row');
      row.append(node('strong', value));
      if (extract) {
        const values = groups.month.map(extract);
        const line = spark(values);
        line.append(svg('title'));
        line.lastChild.textContent = 'Monthly ' + label.toLowerCase() + ' · March through December';
        row.append(line);
      }
      article.append(heading, row);
      return article;
    }),
  );
}

function niceMax(value) {
  const unit = Math.max(1, 10 ** Math.floor(Math.log10(Math.max(value, 1) / 4)));
  return Math.max(4, Math.ceil(value / (4 * unit)) * 4 * unit);
}

export function monthly(target, rows) {
  const width = target.clientWidth;
  if (!width) return;
  const small = width < 440;
  const left = small ? 32 : 42,
    right = small ? 35 : 44;
  const step = (width - left - right) / rows.length;
  const top = 13,
    height = small ? 165 : 206,
    bottom = top + height;
  const chart = svg('svg', {
    viewBox: `0 0 ${width} ${bottom + 33}`,
    class: 'chart',
    role: 'group',
    'aria-label': 'Monthly records and conversion. Focus a month for counts.',
  });
  const max = niceMax(Math.max(...rows.map((r) => r.records)));
  const maxRate = Math.min(
    1,
    Math.max(0.2, Math.ceil(Math.max(...rows.map((r) => r.rate ?? 0)) * 5) / 5),
  );
  const text = (value, x, y, anchor = 'middle') => {
    const el = svg('text', { x, y, 'text-anchor': anchor });
    el.textContent = value;
    chart.append(el);
  };
  for (let i = 0; i <= 4; i++) {
    const y = bottom - (height * i) / 4;
    const count = (max * i) / 4;
    chart.append(svg('line', { x1: left, x2: width - right, y1: y, y2: y, class: 'guide' }));
    text(count >= 1000 ? count / 1000 + 'k' : String(count), left - 8, y + 4, 'end');
    text(pct((maxRate * i) / 4, 0), width - right + 8, y + 4, 'start');
  }
  const tooltip = node('div', '', 'tooltip');
  tooltip.hidden = true;
  const points = [],
    hits = [];
  let series = '';
  rows.forEach((row, i) => {
    const x = left + (i + 0.5) * step;
    const h = (height * row.records) / max,
      w = Math.min(step * 0.6, 38);
    chart.append(
      svg('rect', {
        x: x - w / 2,
        y: bottom - h,
        width: w,
        height: h,
        rx: Math.min(4, h / 2),
        class: 'column',
      }),
    );
    text(row.label, x, bottom + 23);
    if (row.rate !== null) {
      const y = bottom - (height * row.rate) / maxRate;
      series += (i && rows[i - 1].rate !== null ? 'L' : 'M') + x + ' ' + y + ' ';
      points.push(svg('circle', { cx: x, cy: y, r: small ? 3 : 4, class: 'point' }));
    }
    const detail = `${row.label} · ${number(row.records)} records · ${number(row.subscriptions)} subscribed · ${pct(row.rate, 2)}`;
    const hit = svg('rect', {
      x: x - step / 2,
      y: 0,
      width: step,
      height: bottom + 30,
      class: 'hit',
      tabindex: 0,
      role: 'img',
      'aria-label': detail,
    });
    const show = () => {
      tooltip.replaceChildren(
        node('strong', row.label),
        node('div', number(row.records) + ' records'),
        node('div', number(row.subscriptions) + ' subscribed'),
        node('div', pct(row.rate, 2) + ' conversion'),
      );
      tooltip.style.left = Math.max(0, Math.min(width - 161, x + (x > width / 2 ? -168 : 8))) + 'px';
      tooltip.hidden = false;
    };
    hit.onmouseenter = hit.onfocus = hit.onclick = show;
    hit.onmouseleave = hit.onblur = () => {
      tooltip.hidden = true;
    };
    hit.onkeydown = (event) => {
      if (event.key === 'Escape') tooltip.hidden = true;
    };
    hits.push(hit);
  });
  chart.append(svg('path', { d: series, class: 'series' }), ...points, ...hits);
  target.replaceChildren(chart, tooltip);
}

export function donut(target, legend, rows, total) {
  const circle = svg('svg', { viewBox: '0 0 200 200', 'aria-hidden': true });
  let offset = 0;
  for (const { records } of rows) {
    const share = (100 * records) / total;
    const gap = share === 100 ? 0 : Math.min(0.65, share * 0.12);
    circle.append(
      svg('circle', {
        cx: 100,
        cy: 100,
        r: 83,
        fill: 'none',
        'stroke-width': 28,
        pathLength: 100,
        'stroke-dasharray': `${share - gap} ${100 - share + gap}`,
        'stroke-dashoffset': -offset - gap / 2,
        transform: 'rotate(-90 100 100)',
      }),
    );
    offset += share;
  }
  const center = node('div');
  center.append(node('strong', number(total)), node('span', 'Records'));
  target.replaceChildren(circle, center);
  legend.replaceChildren(
    ...rows.map(({ label, records }) => {
      const item = node('div', '', 'share');
      item.append(
        node('b', '', 'key'),
        node('span', label),
        node('span', number(records)),
        node('strong', pct(records / total)),
      );
      return item;
    }),
  );
}

export function rateBar(value, scale = 1) {
  const track = node('div', '', 'track');
  const bar = node('div');
  bar.style.width = (scale ? (100 * value) / scale : 0) + '%';
  track.append(bar);
  return track;
}
