export interface StatementAccountRef {
  bank: string;
  iban?: string;
  externalName?: string;
  holder?: string;
}

export interface StatementRow {
  date: string;
  merchant: string;
  amount: number;
  description: string;
  currency: string;
  account: StatementAccountRef;
}

export type StatementFormat = 'n26' | 'santander';

export interface ParsedStatement {
  format: StatementFormat;
  rows: StatementRow[];
  balance?: number;
}

export class UnsupportedStatementError extends Error {}

export const UNKNOWN_MERCHANT = 'Unknown Merchant';
export const MAX_DESCRIPTION_LENGTH = 200;

export function normalizeMerchant(value: string | undefined): string {
  const merchant = (value ?? '').trim();
  if (merchant.length < 2 || merchant.replace(/[^\p{L}\p{N}\s]/gu, '').trim() === '') {
    return UNKNOWN_MERCHANT;
  }
  return merchant.slice(0, 200);
}

export function clipDescription(value: string | undefined): string {
  return (value ?? '').trim().slice(0, MAX_DESCRIPTION_LENGTH);
}
