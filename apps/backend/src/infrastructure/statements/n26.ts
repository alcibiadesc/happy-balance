import { ParsedStatement, StatementRow, clipDescription, normalizeMerchant } from './types';

export function parseCsvLine(line: string, separator = ','): string[] {
  const fields: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === separator) {
      fields.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields.map((field) => field.trim());
}

export function isN26Csv(text: string): boolean {
  const header = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? '';
  return (
    /Booking Date/i.test(header) && /Partner Name/i.test(header) && /Amount \(EUR\)/i.test(header)
  );
}

export function parseN26Csv(text: string): ParsedStatement {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '');
  const header = parseCsvLine(lines[0] ?? '');
  const column = (name: string) => header.findIndex((h) => h.toLowerCase() === name.toLowerCase());
  const index = {
    date: column('Booking Date'),
    partner: column('Partner Name'),
    reference: column('Payment Reference'),
    account: column('Account Name'),
    amount: column('Amount (EUR)'),
  };

  const rows: StatementRow[] = [];
  for (const line of lines.slice(1)) {
    const values = parseCsvLine(line);
    const date = values[index.date] ?? '';
    const amount = Number(values[index.amount]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount)) continue;
    const accountName = index.account >= 0 ? values[index.account] : undefined;
    rows.push({
      date,
      merchant: normalizeMerchant(values[index.partner]),
      amount,
      description: clipDescription(values[index.reference]),
      currency: 'EUR',
      account: { bank: 'N26', ...(accountName ? { externalName: accountName } : {}) },
    });
  }
  return { format: 'n26', rows };
}
