export const dimensions = {
  occupation: 'Occupation',
  age_band: 'Age group',
  education_level: 'Education',
  outcome: 'Previous outcome',
  attempts: 'Contact count',
  channel: 'Channel',
  weekday: 'Weekday',
  month: 'Month',
};

export const ratio = (successes, records) => (records ? successes / records : null);

// Wilson score interval for a binomial proportion, including zero and full success.
export function interval(successes, records) {
  if (!records) return [null, null];
  const z = 1.95996398454;
  const p = successes / records;
  const center = p + (z * z) / (2 * records);
  const width = z * Math.sqrt((p * (1 - p) + (z * z) / (4 * records)) / records);
  const scale = 1 + (z * z) / records;
  return [Math.max(0, (center - width) / scale), Math.min(1, (center + width) / scale)];
}

export function aggregate(data, filters) {
  const selected = data.blocks.filter((block) =>
    Object.entries(filters).every(([key, value]) => !value || block.filters[key] === value),
  );
  const sum = (get) => selected.reduce((total, block) => total + get(block), 0);
  const groups = {};
  for (const [name, labels] of Object.entries(data.dimensions)) {
    groups[name] = labels.map((label, i) => {
      const records = sum((b) => b.groups[name][i][0]);
      const subscriptions = sum((b) => b.groups[name][i][1]);
      const row = { label, records, subscriptions, rate: ratio(subscriptions, records) };
      if (name === 'month') row.contacts = sum((b) => b.monthlyContacts[i]);
      return row;
    });
  }
  return {
    records: sum((b) => b.records),
    subscriptions: sum((b) => b.subscriptions),
    contacts: sum((b) => b.contacts),
    groups,
  };
}

export function sorted(rows, key, asc) {
  return [...rows].sort((a, b) => {
    if (a[key] === null || b[key] === null) return Number(a[key] === null) - Number(b[key] === null);
    const delta = key === 'label' ? a.label.localeCompare(b.label, 'en') : a[key] - b[key];
    return (asc ? delta : -delta) || b.records - a.records;
  });
}

export function channelRows(data, filters) {
  const channels = data.dimensions.channel.map(
    (channel) => aggregate(data, { ...filters, channel }).groups.month,
  );
  const summary = data.comparisons.find(
    (row) => row.outcome === (filters.outcome || null) && row.attempts === (filters.attempts || null),
  );
  const rows = channels[0].map((cell, i) => {
    const phone = channels[1][i];
    const weight =
      cell.records && phone.records ? (cell.records + phone.records) / summary.sharedRecords : null;
    return { month: cell.label, cell, phone, weight };
  });
  return { rows, summary };
}

export function csvText(rows) {
  // All strings come from the bundled labels. Keep spreadsheet formulas inert.
  const field = (value) => {
    if (value == null) return '';
    const text = typeof value === 'string' && /^[=+@-]/.test(value) ? "'" + value : String(value);
    return '"' + text.replaceAll('"', '""') + '"';
  };
  return rows.map((row) => row.map(field).join(',')).join('\r\n') + '\r\n';
}
