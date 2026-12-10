import { Account, PrismaClient } from '@prisma/client';
import { HashGenerationService } from '@domain/services/HashGenerationService';
import { TransactionFactory } from '@domain/factories/TransactionFactory';
import { ImportSelectedTransactionsUseCase } from '@application/use-cases/ImportSelectedTransactionsUseCase';
import { DuplicateDetectionService } from '@domain/services/DuplicateDetectionService';
import { PrismaTransactionRepository } from '../repositories/PrismaTransactionRepository';
import { parseStatement } from './parseStatement';
import { accountRefKey, matchAccount, proposeAccount } from './accountMatching';
import { StatementFormat, StatementRow } from './types';

export interface StatementPreviewAccount {
  id: string;
  name: string;
  bank: string;
  entity: string;
  iban: string | null;
  created: boolean;
}

export interface StatementPreviewTransaction extends Omit<StatementRow, 'account'> {
  type: 'INCOME' | 'EXPENSE';
  hash: string;
  accountId: string;
  accountName: string;
  entity: string;
  isDuplicate: boolean;
}

export interface StatementPreview {
  format: StatementFormat;
  balance?: number;
  accounts: StatementPreviewAccount[];
  transactions: StatementPreviewTransaction[];
}

export interface StatementImportResult {
  preview: StatementPreview;
  imported: number;
  duplicates: number;
  linked: number;
}

export class StatementImportService {
  private readonly hashes = new HashGenerationService();

  constructor(
    private readonly prisma: PrismaClient,
    private readonly userId: string
  ) {}

  async preview(
    buffer: Buffer,
    options: { createAccounts?: boolean } = {}
  ): Promise<StatementPreview> {
    const createAccounts = options.createAccounts ?? true;
    const statement = parseStatement(buffer);
    const existingAccounts = await this.prisma.account.findMany({ where: { userId: this.userId } });
    const resolved = new Map<string, { account: Account; created: boolean }>();

    for (const row of statement.rows) {
      const key = accountRefKey(row.account);
      if (resolved.has(key)) continue;
      const match = matchAccount(existingAccounts, row.account);
      if (match) {
        resolved.set(key, { account: match, created: false });
      } else {
        const account = createAccounts
          ? await this.createAccount(existingAccounts, row.account)
          : this.draftAccount(row.account);
        existingAccounts.push(account);
        resolved.set(key, { account, created: true });
      }
    }

    const rows = statement.rows.map((row) => {
      const { account } = resolved.get(accountRefKey(row.account))!;
      const type: 'INCOME' | 'EXPENSE' = row.amount < 0 ? 'EXPENSE' : 'INCOME';
      const hash = this.hashes.generateTransactionHash({
        date: row.date,
        merchant: row.merchant,
        amount: Math.abs(row.amount),
        currency: row.currency,
      });
      return { row, account, type, hash };
    });

    const remaining = await this.existingCounts(rows.map((r) => r.hash));
    const transactions = rows.map(({ row, account, type, hash }) => {
      const key = `${hash}|${type}`;
      const available = remaining.get(key) ?? 0;
      if (available > 0) remaining.set(key, available - 1);
      return {
        date: row.date,
        merchant: row.merchant,
        amount: row.amount,
        description: row.description,
        currency: row.currency,
        type,
        hash,
        accountId: account.id,
        accountName: account.name,
        entity: account.entity,
        isDuplicate: available > 0,
      };
    });

    return {
      format: statement.format,
      ...(statement.balance !== undefined ? { balance: statement.balance } : {}),
      accounts: Array.from(resolved.values(), ({ account, created }) => ({
        id: account.id,
        name: account.name,
        bank: account.bank,
        entity: account.entity,
        iban: account.iban,
        created,
      })),
      transactions,
    };
  }

  async import(buffer: Buffer, options: { dryRun?: boolean } = {}): Promise<StatementImportResult> {
    const preview = await this.preview(buffer, { createAccounts: !options.dryRun });
    const fresh = preview.transactions.filter((tx) => !tx.isDuplicate);
    const duplicates = preview.transactions.length - fresh.length;
    if (options.dryRun) return { preview, imported: 0, duplicates, linked: 0 };

    const linked = await this.linkExistingToAccounts(
      preview.transactions.filter((tx) => tx.isDuplicate)
    );
    if (fresh.length === 0) return { preview, imported: 0, duplicates, linked };

    const useCase = new ImportSelectedTransactionsUseCase(
      new PrismaTransactionRepository(this.prisma, this.userId),
      new DuplicateDetectionService(),
      new TransactionFactory()
    );
    const result = await useCase.execute({
      transactions: fresh.map((tx) => ({
        hash: tx.hash,
        date: tx.date,
        merchant: tx.merchant,
        amount: tx.amount,
        description: tx.description,
        currency: tx.currency,
        accountId: tx.accountId,
      })),
      currency: 'EUR',
      duplicateDetectionEnabled: false,
      skipDuplicates: true,
      autoCategorizationEnabled: true,
    });
    if (result.isFailure()) throw new Error(result.getError().message);
    return { preview, imported: result.getValue().summary.successful, duplicates, linked };
  }

  private async linkExistingToAccounts(duplicates: StatementPreviewTransaction[]): Promise<number> {
    const targets = new Map<string, { hash: string; type: string; accountId: string }>();
    for (const tx of duplicates) targets.set(`${tx.hash}|${tx.type}`, tx);
    let linked = 0;
    for (const { hash, type, accountId } of targets.values()) {
      const result = await this.prisma.transaction.updateMany({
        where: { userId: this.userId, hash, type, accountId: null },
        data: { accountId },
      });
      linked += result.count;
    }
    return linked;
  }

  private async existingCounts(hashes: string[]): Promise<Map<string, number>> {
    const unique = Array.from(new Set(hashes));
    if (unique.length === 0) return new Map();
    const grouped = await this.prisma.transaction.groupBy({
      by: ['hash', 'type'],
      where: { userId: this.userId, hash: { in: unique } },
      _count: { _all: true },
    });
    return new Map(grouped.map((g) => [`${g.hash}|${g.type}`, g._count._all]));
  }

  private draftAccount(ref: StatementRow['account']): Account {
    const now = new Date();
    return {
      ...proposeAccount(ref),
      id: '',
      isActive: true,
      userId: this.userId,
      createdAt: now,
      updatedAt: now,
    };
  }

  private async createAccount(existing: Account[], ref: StatementRow['account']): Promise<Account> {
    const proposal = proposeAccount(ref);
    let name = proposal.name;
    for (let n = 2; existing.some((account) => account.name === name); n++) {
      name = `${proposal.name} (${n})`;
    }
    return this.prisma.account.create({ data: { ...proposal, name, userId: this.userId } });
  }
}
