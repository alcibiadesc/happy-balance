import { describe, expect, it } from 'vitest';
import { matchAccount, proposeAccount } from '@infrastructure/statements/accountMatching';

const accounts = [
  {
    id: 'a1',
    name: 'N26 Cuenta Principal',
    bank: 'N26',
    iban: null,
    externalName: 'Cuenta Principal',
    entity: 'Personal',
  },
  {
    id: 'a2',
    name: 'Santander ···7890',
    bank: 'Santander',
    iban: 'ES0012345678901234567890',
    externalName: null,
    entity: 'Empresa De Prueba SL',
  },
];

describe('matchAccount', () => {
  it('matches by IBAN ignoring spaces', () => {
    expect(
      matchAccount(accounts, { bank: 'Santander', iban: 'ES00 1234 5678 90 1234567890' })?.id
    ).toBe('a2');
  });

  it('matches N26 accounts by bank and account name', () => {
    expect(matchAccount(accounts, { bank: 'N26', externalName: 'cuenta principal' })?.id).toBe(
      'a1'
    );
    expect(
      matchAccount(accounts, { bank: 'N26', externalName: 'Cuenta de Ahorro' })
    ).toBeUndefined();
  });
});

describe('proposeAccount', () => {
  it('puts company holders in their own entity', () => {
    expect(
      proposeAccount({
        bank: 'Santander',
        iban: 'ES00 1234 5678 90 1234567890',
        holder: 'EMPRESA DE PRUEBA SL',
      })
    ).toEqual({
      name: 'Santander ···7890',
      bank: 'Santander',
      iban: 'ES0012345678901234567890',
      externalName: null,
      entity: 'Empresa De Prueba SL',
    });
  });

  it('keeps personal holders and N26 accounts in Personal', () => {
    expect(proposeAccount({ bank: 'Santander', iban: 'ES0012', holder: 'JUAN PEREZ' }).entity).toBe(
      'Personal'
    );
    expect(proposeAccount({ bank: 'N26', externalName: 'Cuenta Autónomos' })).toMatchObject({
      name: 'N26 Cuenta Autónomos',
      entity: 'Personal',
    });
  });
});
