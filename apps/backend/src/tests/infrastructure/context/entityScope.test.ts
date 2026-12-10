import { describe, expect, it } from 'vitest';
import {
  entitySql,
  entityWhere,
  parseEntityHeader,
  runWithEntity,
} from '@infrastructure/context/entityScope';

describe('entity scope', () => {
  it('does not filter without an entity', () => {
    expect(entityWhere()).toEqual({});
    expect(entitySql().sql).toBe('');
  });

  it('includes unassigned transactions in the default entity', () => {
    runWithEntity('Personal', () => {
      expect(entityWhere()).toEqual({
        AND: [{ OR: [{ account: { entity: 'Personal' } }, { accountId: null }] }],
      });
      expect(entitySql('t').sql).toContain('t."accountId" IS NULL');
    });
  });

  it('filters other entities strictly by account', () => {
    runWithEntity('Empresa De Prueba SL', () => {
      expect(entityWhere()).toEqual({ AND: [{ account: { entity: 'Empresa De Prueba SL' } }] });
      const sql = entitySql();
      expect(sql.sql).not.toContain('IS NULL');
      expect(sql.values).toEqual(['Empresa De Prueba SL']);
    });
  });

  it('keeps the entity across awaits', async () => {
    await runWithEntity('Empresa De Prueba SL', async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      expect(entityWhere()).toEqual({ AND: [{ account: { entity: 'Empresa De Prueba SL' } }] });
    });
  });

  it('decodes the header and ignores invalid values', () => {
    expect(parseEntityHeader(encodeURIComponent('Empresa De Prueba SL'))).toBe(
      'Empresa De Prueba SL'
    );
    expect(parseEntityHeader('%E0%A4%A')).toBeUndefined();
    expect(parseEntityHeader('  ')).toBeUndefined();
    expect(parseEntityHeader(undefined)).toBeUndefined();
  });
});
