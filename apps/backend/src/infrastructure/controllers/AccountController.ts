import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { DEFAULT_ENTITY } from '@infrastructure/context/entityScope';
import {
  BadRequestError,
  NotFoundError,
  successResponse,
  validateBody,
} from '@infrastructure/errors';

const UpdateAccountSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  entity: z.string().trim().min(1).max(100).optional(),
  isActive: z.boolean().optional(),
});

export class AccountController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly userId: string
  ) {}

  async list(_req: Request, res: Response): Promise<void> {
    const accounts = await this.prisma.account.findMany({
      where: { userId: this.userId },
      orderBy: [{ entity: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { transactions: true } } },
    });
    successResponse(
      res,
      accounts.map(({ _count, ...account }) => ({
        ...account,
        transactionCount: _count.transactions,
      }))
    );
  }

  async entities(_req: Request, res: Response): Promise<void> {
    const grouped = await this.prisma.account.groupBy({
      by: ['entity'],
      where: { userId: this.userId, isActive: true },
    });
    const names = new Set([DEFAULT_ENTITY, ...grouped.map((g) => g.entity)]);
    successResponse(
      res,
      Array.from(names).sort((a, b) =>
        a === DEFAULT_ENTITY ? -1 : b === DEFAULT_ENTITY ? 1 : a.localeCompare(b)
      )
    );
  }

  async assertOwned(accountIds: string[]): Promise<void> {
    const unique = Array.from(new Set(accountIds));
    if (unique.length === 0) return;
    const owned = await this.prisma.account.count({
      where: { userId: this.userId, id: { in: unique } },
    });
    if (owned !== unique.length) throw new BadRequestError('Unknown account');
  }

  async update(req: Request, res: Response): Promise<void> {
    const data = validateBody(UpdateAccountSchema, req);
    const id = String(req.params.id);
    const existing = await this.prisma.account.findFirst({ where: { id, userId: this.userId } });
    if (!existing) throw new NotFoundError('Account not found');
    const account = await this.prisma.account.update({ where: { id }, data });
    successResponse(res, account);
  }
}
