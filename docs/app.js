import { aggregate, channelRows, csvText, dimensions, interval, sorted } from './analysis.js';
import { donut, metrics, monthly, node, number, pct, rateBar } from './charts.js';
import { icon } from './icons.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const pages = {
  overview: 'Campaign overview',
  segments: 'Segment explorer',
  channels: 'Channel comparison',
  quality: 'Data quality',
};
const fields = {
  default: 'Credit in default',
  education: 'Education',
  housing: 'Housing loan',
  loan: 'Personal loan',
  job: 'Occupation',
  marital: 'Marital status',
};
const order = { key: 'rate', asc: false };
let page, data, sample, download;

function table(target, headings, rows) {
  const el = node('table');
  const head = el.createTHead().insertRow();
  headings.forEach((h) => head.append(node('th', h)));
  const body = el.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().textContent = value;
  }
  target.replaceChildren(el);
}

function seriesRow(label, value, text, scale = 1) {
  const row = node('div', '', 'bar-row');
  row.append(node('span', label), rateBar(value, scale), node('strong', text));
  return row;
}

function detailRows(name, rows) {
  return [
    [name, 'Records', 'Subscriptions', 'Conversion fraction', 'Wilson lower 95%', 'Wilson upper 95%'],
    ...rows.map((r) => [
      r.label,
      r.records,
      r.subscriptions,
      r.rate,
      ...interval(r.subscriptions, r.records),
    ]),
  ];
}

function overview() {
  const { groups, records } = sample;
  monthly($('#monthly'), groups.month);
  table(
    $('#monthly-table'),
    ['Month', 'Records', 'Subscribed', 'Rate'],
    groups.month.map((r) => [r.label, number(r.records), number(r.subscriptions), pct(r.rate)]),
  );
  donut($('#donut'), $('#shares'), groups.channel, records);
  const jobs = sorted(
    groups.occupation.filter((r) => r.records >= 50),
    'rate',
    false,
  ).slice(0, 5);
  $('#jobs-caption').textContent = jobs.length
    ? 'Highest observed rates among groups with 50+ records'
    : 'No occupation in this selection has 50 records. Explore segments for all results.';
  $('#jobs').replaceChildren(...jobs.map((r) => seriesRow(r.label, r.rate, pct(r.rate), jobs[0].rate)));
  table(
    $('#frequency'),
    ['Contacts', 'Records', 'Subscribed', 'Rate'],
    groups.attempts.map((r) => [r.label, number(r.records), number(r.subscriptions), pct(r.rate)]),
  );
  // Keep the monthly contact totals alongside the count and uncertainty columns.
  download = detailRows('Month', groups.month);
  download[0].push('Contacts');
  groups.month.forEach((row, i) => download[i + 1].push(row.contacts));
}

function segments() {
  const key = $('#dimension').value;
  const rows = sorted(sample.groups[key], order.key, order.asc);
  for (const button of $$('[data-sort]')) {
    const active = button.dataset.sort === order.key;
    const th = button.parentNode;
    th.removeAttribute('aria-sort');
    if (active) th.setAttribute('aria-sort', order.asc ? 'ascending' : 'descending');
  }
  const body = $('#segment-table tbody');
  body.replaceChildren();
  for (const row of rows) {
    const tr = body.insertRow();
    const label = tr.insertCell();
    label.textContent = row.label;
    if (row.records > 0 && row.records < 50) label.append(node('span', 'Small sample', 'flag'));
    tr.insertCell().textContent = number(row.records);
    tr.insertCell().textContent = number(row.subscriptions);
    const cell = tr.insertCell();
    const value = node('div', '', 'rate');
    value.append(rateBar(row.rate), node('strong', pct(row.rate, 2)));
    cell.append(value);
    tr.insertCell().textContent = row.records
      ? interval(row.subscriptions, row.records)
          .map((n) => pct(n))
          .join(' – ')
      : '—';
  }
  download = detailRows(dimensions[key], rows);
}

function channels(filters) {
  const { rows, summary } = channelRows(data, filters);
  const el = $('#comparison');
  el.replaceChildren();
  for (const [title, rates] of [
    ['Observed rates', summary.observed],
    ['Common month mix', summary.standardized],
  ]) {
    const block = node('div');
    const header = node('div', '', 'row');
    header.append(node('h3', title));
    block.append(header);
    if (rates.Cellular != null && rates.Telephone != null) {
      const difference = 100 * (rates.Cellular - rates.Telephone);
      header.append(node('strong', difference.toFixed(2) + ' pp gap'));
      for (const name of data.dimensions.channel) {
        block.append(seriesRow(name, rates[name], pct(rates[name], 2)));
      }
    } else block.append(node('p', 'No comparable months are available.'));
    el.append(block);
  }
  $('#coverage').textContent =
    `The common mix covers ${number(summary.sharedRecords)} of ${number(summary.total)} records across ${summary.sharedMonths} shared months. Gaps are cellular minus telephone in percentage points (pp).`;
  table(
    $('#channel-table'),
    ['Month', 'Cellular records', 'Cellular rate', 'Telephone records', 'Telephone rate', 'Weight'],
    rows.map(({ month, cell, phone, weight }) => [
      month,
      number(cell.records),
      pct(cell.rate),
      number(phone.records),
      pct(phone.rate),
      pct(weight),
    ]),
  );
  download = [
    [
      'Month',
      'Cellular records',
      'Cellular subscriptions',
      'Telephone records',
      'Telephone subscriptions',
      'Common weight',
      'Cellular rate',
      'Telephone rate',
    ],
    ...rows.map(({ month, cell, phone, weight }) => [
      month,
      cell.records,
      cell.subscriptions,
      phone.records,
      phone.subscriptions,
      weight,
      cell.rate,
      phone.rate,
    ]),
  ];
  for (const [label, rates] of [
    ['Observed', summary.observed],
    ['Standardized', summary.standardized],
  ]) {
    download.push([label, '', '', '', '', '', rates.Cellular, rates.Telephone]);
  }
}

function quality() {
  const q = data.quality;
  $('#unknowns').textContent =
    `${number(q.unknownRows)} records contain at least one “unknown”. Fields overlap.`;
  const unknown = Object.entries(q.unknown);
  const max = Math.max(...Object.values(q.unknown));
  $('#fields').replaceChildren(
    ...unknown.map(([key, value]) =>
      seriesRow(fields[key], value, number(value) + ' · ' + pct(value / q.clean), max),
    ),
  );
  const facts = [
    ['Source nulls', q.missing, 'Literal “unknown” entries are preserved as categories.'],
    ['Exact duplicates', q.duplicates, 'Only the first copy is included in the analysis.'],
    [
      'No recorded interval',
      q.sentinels,
      'The code 999 in pdays is excluded from elapsed-day statistics.',
    ],
  ];
  $('#audit').replaceChildren(
    ...facts.map(([label, count, note]) => {
      const entry = node('div');
      entry.append(node('strong', number(count) + ' · ' + label), node('p', note));
      return entry;
    }),
  );
  download = [
    ['Measure', 'Records'],
    ['Source records', q.original],
    ['Analyzed records', q.clean],
    ...facts.map(([label, value]) => [label, value]),
    ['Records with unknowns', q.unknownRows],
    ...unknown.map(([key, value]) => ['Unknown ' + fields[key], value]),
  ];
}

function render() {
  const filters = {};
  for (const select of $$('.filters select')) {
    if (page !== 'quality' && !(page === 'channels' && select.id === 'channel'))
      filters[select.id] = select.value;
  }
  sample = aggregate(data, filters);
  const warning = $('#warning');
  const sparse = page === 'channels' && sample.groups.channel.some((row) => row.records < 50);
  warning.hidden = sample.records >= 50 && !sparse;
  warning.textContent = sparse
    ? 'At least one channel has fewer than 50 records. Small samples can produce unstable rates and gaps.'
    : `Only ${sample.records} records match these filters. Rates from small samples can vary widely.`;
  metrics($('.metrics'), sample, page === 'quality' ? data.quality : null);
  ({ overview, segments, channels, quality })[page](filters);
  const context = Object.entries(filters).filter(([, value]) => value);
  if (context.length)
    download = download.map((row, i) => [
      ...row,
      ...context.map(([key, value]) => (i ? value : 'Filter · ' + dimensions[key])),
    ]);
  $('#export').title =
    'Download ' +
    {
      overview: 'monthly summary',
      segments: 'segment results',
      channels: 'channel comparison',
      quality: 'quality summary',
    }[page];
}

function navigate() {
  const route = location.hash.slice(1);
  page = Object.hasOwn(pages, route) ? route : 'overview';
  $('h1').textContent = pages[page];
  document.title = pages[page] + ' · BankScope';
  for (const link of $$('nav a')) {
    const active = link.hash === '#' + page;
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
    $(link.hash).hidden = !active;
  }
  $('.filters').hidden = page === 'quality';
  $('#channel').parentElement.hidden = page === 'channels';
  render();
  window.scrollTo(0, 0);
}

function exportCsv() {
  const url = URL.createObjectURL(new Blob([csvText(download)], { type: 'text/csv;charset=utf-8' }));
  const link = node('a');
  link.href = url;
  link.download = 'bank-' + page + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setup() {
  for (const select of $$('.filters select')) {
    for (const label of data.dimensions[select.id]) {
      const text = select.id === 'attempts' ? label + (label === '1' ? ' contact' : ' contacts') : label;
      select.add(new Option(text, label));
    }
    select.onchange = render;
  }
  $('#reset').onclick = () => {
    for (const select of $$('.filters select')) select.value = '';
    render();
  };
  for (const [key, label] of Object.entries(dimensions)) $('#dimension').add(new Option(label, key));
  $('#dimension').onchange = render;
  $('#all-jobs').onclick = () => {
    $('#dimension').value = 'occupation';
    order.key = 'rate';
    order.asc = false;
  };
  for (const button of $$('[data-sort]')) {
    button.onclick = () => {
      const key = button.dataset.sort;
      order.asc = key === order.key ? !order.asc : key === 'label';
      order.key = key;
      render();
    };
  }
  $('#chart-mode').onclick = (event) => {
    const button = event.currentTarget;
    const isTable = $('#monthly-table').hidden;
    $('#monthly-table').hidden = !isTable;
    $('#plot').hidden = isTable;
    button.title = isTable ? 'Show monthly chart' : 'Show monthly table';
    button.setAttribute('aria-label', button.title);
    button.replaceChildren(icon(isTable ? 'bars' : 'table'));
  };
  $('#export').onclick = exportCsv;
  $('#export').disabled = false;
  $('.metrics').hidden = false;
  for (const link of $$('nav a, .brand')) {
    link.addEventListener('click', (event) => {
      if (location.hash === link.hash) {
        event.preventDefault();
        window.scrollTo(0, 0);
      }
    });
  }
  window.addEventListener('hashchange', navigate);
  navigate();
  new ResizeObserver(() => {
    if (page === 'overview' && !$('#plot').hidden) monthly($('#monthly'), sample.groups.month);
  }).observe($('#monthly'));
}

async function start() {
  $$('[data-icon]').forEach((el) => el.replaceWith(icon(el.dataset.icon)));
  $('.skip').onclick = (event) => {
    event.preventDefault();
    $('#main').focus();
  };
  $$('.method').forEach((el) => (el.onclick = () => $('dialog').showModal()));
  $('#close').onclick = () => $('dialog').close();
  $('#theme').onclick = (event) => {
    const dark = document.body.classList.toggle('dark');
    const toggle = event.currentTarget;
    toggle.title = dark ? 'Light mode' : 'Dark mode';
    toggle.setAttribute('aria-label', 'Switch to ' + toggle.title.toLowerCase());
    toggle.replaceChildren(icon(dark ? 'sun' : 'moon'));
  };
  try {
    const response = await fetch('campaigns.json');
    if (!response.ok) throw new Error('Missing report');
    data = await response.json();
    if (data.version !== 1 || !data.blocks.length) throw new Error('Invalid report');
    setup();
    $('#status').hidden = true;
  } catch {
    $('#status').textContent =
      'Campaign data could not load. Serve the docs folder over HTTP and refresh.';
    $('#export').disabled = true;
  }
}
start();
