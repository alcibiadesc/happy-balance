import { DEFAULT_ENTITY } from '../context/entityScope';
import { StatementAccountRef } from './types';

export interface AccountLike {
  id: string;
  name: string;
  bank: string;
  iban: string | null;
  externalName: string | null;
  entity: string;
}

export interface AccountProposal {
  name: string;
  bank: string;
  iban: string | null;
  externalName: string | null;
  entity: string;
}

const COMPANY_SUFFIX = /\b(S\.?L\.?U?|S\.?A\.?U?|S\.?COOP\.?|S\.?L\.?L\.?)\.?$/i;

export function normalizeIban(iban: string | null | undefined): string | null {
  const cleaned = (iban ?? '').replace(/\s+/g, '').toUpperCase();
  return cleaned === '' ? null : cleaned;
}

export function accountRefKey(ref: StatementAccountRef): string {
  return normalizeIban(ref.iban) ?? `${ref.bank}::${(ref.externalName ?? '').toLowerCase()}`;
}

export function matchAccount<T extends AccountLike>(
  accounts: T[],
  ref: StatementAccountRef
): T | undefined {
  const iban = normalizeIban(ref.iban);
  if (iban) {
    const byIban = accounts.find((account) => normalizeIban(account.iban) === iban);
    if (byIban) return byIban;
  }
  if (ref.externalName) {
    const external = ref.externalName.toLowerCase();
    return accounts.find(
      (account) =>
        account.bank.toLowerCase() === ref.bank.toLowerCase() &&
        (account.externalName ?? '').toLowerCase() === external
    );
  }
  return undefined;
}

export function isCompanyName(holder: string): boolean {
  return COMPANY_SUFFIX.test(holder.trim());
}

function titleCaseCompany(holder: string): string {
  return holder
    .trim()
    .split(/\s+/)
    .map((word) =>
      COMPANY_SUFFIX.test(word) && word.replace(/\./g, '').length <= 5
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    )
    .join(' ');
}

export function proposeAccount(ref: StatementAccountRef): AccountProposal {
  const iban = normalizeIban(ref.iban);
  const entity =
    ref.holder && isCompanyName(ref.holder) ? titleCaseCompany(ref.holder) : DEFAULT_ENTITY;
  const suffix = ref.externalName ?? (iban ? `···${iban.slice(-4)}` : 'principal');
  return {
    name: `${ref.bank} ${suffix}`.slice(0, 100),
    bank: ref.bank,
    iban,
    externalName: ref.externalName ?? null,
    entity,
  };
}
