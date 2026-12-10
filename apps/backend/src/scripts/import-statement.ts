import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { StatementImportService } from '@infrastructure/statements/StatementImportService';

const USAGE =
  'Uso: node dist/scripts/import-statement.js [--simular] [--usuario=NOMBRE] FICHERO...';

const euros = (value: number) =>
  value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

async function resolveUserId(prisma: PrismaClient, username?: string): Promise<string> {
  if (username) {
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user) throw new Error(`No existe el usuario «${username}»`);
    return user.id;
  }
  const users = await prisma.user.findMany({
    where: { isActive: true, transactions: { some: {} } },
    select: { id: true },
  });
  if (users.length !== 1) {
    throw new Error(
      `Hay ${users.length} usuarios con movimientos: indica cuál con --usuario=NOMBRE`
    );
  }
  return users[0]!.id;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--simular');
  const username = args.find((arg) => arg.startsWith('--usuario='))?.split('=')[1];
  const files = args.filter((arg) => !arg.startsWith('--'));
  if (files.length === 0) throw new Error(USAGE);

  const prisma = new PrismaClient();
  try {
    const service = new StatementImportService(prisma, await resolveUserId(prisma, username));
    for (const file of files) {
      const { preview, imported, duplicates, linked } = await service.import(readFileSync(file), {
        dryRun,
      });
      const dates = preview.transactions.map((tx) => tx.date).sort();
      console.log(
        `${basename(file).replace(/^hb-\d+-\d+-/, '')}: formato ${preview.format}, ${preview.transactions.length} movimientos (${dates[0] ?? '-'} a ${dates[dates.length - 1] ?? '-'})`
      );
      for (const account of preview.accounts) {
        const rows = preview.transactions.filter((tx) => tx.accountName === account.name);
        const fresh = rows.filter((tx) => !tx.isDuplicate).length;
        console.log(
          `  ${account.name} [${account.entity}]${account.created ? ' (cuenta nueva)' : ''}: ${fresh} nuevos, ${rows.length - fresh} ya estaban`
        );
      }
      if (preview.balance !== undefined)
        console.log(`  saldo según el extracto: ${euros(preview.balance)}`);
      console.log(
        dryRun
          ? `  simulación: no se ha escrito nada (${duplicates} duplicados)`
          : `  importados ${imported}, ya estaban ${duplicates}${linked ? ` (${linked} asignados ahora a su cuenta)` : ''}`
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
