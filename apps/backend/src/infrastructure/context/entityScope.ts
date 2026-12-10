import { AsyncLocalStorage } from 'node:async_hooks';
import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';

export const DEFAULT_ENTITY = 'Personal';
export const ENTITY_HEADER = 'x-entity';

const storage = new AsyncLocalStorage<{ entity?: string }>();

export function runWithEntity<T>(entity: string | undefined, fn: () => T): T {
  return storage.run({ entity }, fn);
}

export function currentEntity(): string | undefined {
  return storage.getStore()?.entity;
}

export function entityWhere(): Prisma.TransactionWhereInput {
  const entity = currentEntity();
  if (!entity) return {};
  const byAccount: Prisma.TransactionWhereInput = { account: { entity } };
  return {
    AND: [entity === DEFAULT_ENTITY ? { OR: [byAccount, { accountId: null }] } : byAccount],
  };
}

export function entitySql(alias?: string): Prisma.Sql {
  const entity = currentEntity();
  if (!entity) return Prisma.empty;
  const column = Prisma.raw(alias ? `${alias}."accountId"` : '"accountId"');
  const scoped = Prisma.sql`${column} IN (SELECT id FROM accounts WHERE entity = ${entity})`;
  return entity === DEFAULT_ENTITY
    ? Prisma.sql`AND (${scoped} OR ${column} IS NULL)`
    : Prisma.sql`AND ${scoped}`;
}

export function parseEntityHeader(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const entity = decodeURIComponent(value).trim();
    return entity.length > 0 && entity.length <= 100 ? entity : undefined;
  } catch {
    return undefined;
  }
}

export function entityScopeMiddleware(req: Request, _res: Response, next: NextFunction): void {
  runWithEntity(parseEntityHeader(req.header(ENTITY_HEADER)), () => next());
}
