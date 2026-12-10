import { CellValue } from './xlsx';
import { ParsedStatement, StatementRow, clipDescription, normalizeMerchant } from './types';

const HEADER_DATE = 'fecha operación';

function text(cell: CellValue | undefined): string {
  return cell === null || cell === undefined ? '' : String(cell).trim();
}

function parseSpanishNumber(cell: CellValue | undefined): number {
  if (typeof cell === 'number') return cell;
  const cleaned = text(cell)
    .replace(/[^\d,.-]/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  return cleaned === '' ? Number.NaN : Number(cleaned);
}

function parseSpanishDate(cell: CellValue | undefined): string | null {
  const match = text(cell).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
}

function valueBelow(rows: CellValue[][], label: string): string | undefined {
  for (let r = 0; r < rows.length - 1; r++) {
    const c = (rows[r] ?? []).findIndex((cell) => text(cell).toLowerCase() === label);
    if (c >= 0) return text(rows[r + 1]?.[c]) || undefined;
  }
  return undefined;
}

export function isSantanderSheet(rows: CellValue[][]): boolean {
  return (
    rows.some((row) => text(row[0]).toLowerCase() === HEADER_DATE) &&
    rows.some((row) => row.some((cell) => text(cell).toLowerCase() === 'concepto'))
  );
}

function withoutCardNumber(concept: string): string {
  return concept
    .replace(/,?\s*Tarjeta\s+\d{12,19}\s*/gi, '')
    .replace(/,?\s*Tarj\.\s*:\*?\d+/gi, '')
    .trim();
}

export function splitSantanderConcept(concept: string): { merchant: string; description: string } {
  const cleaned = concept.replace(/\s+/g, ' ').trim();
  const transfer = cleaned.match(
    /^Transferencia(?: Inmediata)?(?: De| A Favor De)\s+(.+?)(?:,\s*Concepto\s+|\s+Concepto\s+)(.*)$/i
  );
  if (transfer) {
    return {
      merchant: transfer[1]!.replace(/[,\s]+$/, ''),
      description: transfer[2]!.replace(/\.$/, '').trim(),
    };
  }
  const plainTransfer = cleaned.match(
    /^Transferencia(?: Inmediata)?(?: De| A Favor De)\s+(.+?)(?:,\s*\.?)?$/i
  );
  if (plainTransfer) {
    return { merchant: plainTransfer[1]!.replace(/[,\s]+$/, ''), description: '' };
  }
  const purchase = cleaned.match(/^Compra(?: Internet En)?\s+([^,]+),/i);
  if (purchase) {
    return { merchant: purchase[1]!.trim(), description: withoutCardNumber(cleaned) };
  }
  return { merchant: cleaned.split(',')[0]!.trim(), description: withoutCardNumber(cleaned) };
}

export function parseSantanderSheet(rows: CellValue[][]): ParsedStatement {
  const headerIndex = rows.findIndex((row) => text(row[0]).toLowerCase() === HEADER_DATE);
  const header = (rows[headerIndex] ?? []).map((cell) => text(cell).toLowerCase());
  const column = (name: string) => header.indexOf(name);
  const index = {
    date: column(HEADER_DATE),
    concept: column('concepto'),
    amount: column('importe'),
    currency: column('divisa'),
    balance: column('saldo'),
  };

  const iban = valueBelow(rows, 'cuenta')?.replace(/\s+/g, '');
  const holder = valueBelow(rows, 'titular');
  const account = {
    bank: 'Santander',
    ...(iban ? { iban } : {}),
    ...(holder ? { holder } : {}),
  };

  const parsed: StatementRow[] = [];
  let balance: number | undefined;
  for (const row of rows.slice(headerIndex + 1)) {
    const date = parseSpanishDate(row[index.date]);
    const amount = parseSpanishNumber(row[index.amount]);
    if (!date || !Number.isFinite(amount)) continue;
    if (balance === undefined && index.balance >= 0) {
      const rowBalance = parseSpanishNumber(row[index.balance]);
      if (Number.isFinite(rowBalance)) balance = rowBalance;
    }
    const { merchant, description } = splitSantanderConcept(text(row[index.concept]));
    parsed.push({
      date,
      merchant: normalizeMerchant(merchant),
      amount,
      description: clipDescription(description),
      currency: text(row[index.currency]) || 'EUR',
      account,
    });
  }
  return { format: 'santander', rows: parsed, ...(balance !== undefined ? { balance } : {}) };
}
