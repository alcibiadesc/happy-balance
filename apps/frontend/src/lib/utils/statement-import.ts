import { getApiUrl, getAuthHeadersForUpload } from './api-helpers';
import type { ParsedTransaction } from './csv-parser';

export interface StatementPreviewTransaction {
  date: string;
  merchant: string;
  amount: number;
  description: string;
  currency: string;
  type: 'INCOME' | 'EXPENSE';
  hash: string;
  accountId: string;
  accountName: string;
  entity: string;
  isDuplicate: boolean;
}

export interface StatementPreview {
  format: 'n26' | 'santander';
  balance?: number;
  accounts: Array<{ id: string; name: string; bank: string; entity: string; created: boolean }>;
  transactions: StatementPreviewTransaction[];
}

export class StatementImportError extends Error {}

export async function previewStatement(file: File): Promise<StatementPreview> {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch(`${getApiUrl()}/import/statement`, {
    method: 'POST',
    headers: getAuthHeadersForUpload(),
    body: form,
  });
  if (response.status === 400) throw new StatementImportError('import.errors.unsupported_bank');
  if (!response.ok) throw new StatementImportError('import.errors.parse_failed');
  const body = await response.json();
  return body.data as StatementPreview;
}

export function toParsedTransactions(
  preview: StatementPreview,
  fileIndex: number
): ParsedTransaction[] {
  return preview.transactions.map((tx, index) => ({
    id: `stmt-${fileIndex}-${index}`,
    hash: tx.hash,
    date: tx.date,
    partner: tx.merchant,
    type: '',
    description: tx.description,
    account: tx.accountName,
    accountId: tx.accountId,
    entity: tx.entity,
    amount: tx.amount,
    selected: !tx.isDuplicate,
    isDuplicate: tx.isDuplicate,
  }));
}
