import { describe, expect, it } from 'vitest';
import { parseStatement } from '@infrastructure/statements/parseStatement';
import { splitSantanderConcept } from '@infrastructure/statements/santander';
import { UnsupportedStatementError } from '@infrastructure/statements/types';
import { buildXlsx } from './xlsxFixture';

const N26_CSV = [
  '"Booking Date","Value Date","Partner Name","Partner Iban",Type,"Payment Reference","Account Name","Amount (EUR)","Original Amount","Original Currency","Exchange Rate"',
  '2026-12-09,2026-12-08,"LM TAMARACEITE",,Presentment,,"Cuenta Autónomos",-7.49,7.49,EUR,1',
  '2026-12-09,2026-12-09,"Ana Ejemplo",ES00,MoneyBeam,"Lo que me debes de Mercadona, gracias","Cuenta Principal",48.94,,,',
  '2026-12-01,2026-12-01,,,Credit Transfer,"Intereses cuenta N26","Cuenta de Ahorro",23.51,,,',
].join('\n');

const santanderRows = [
  [null, null, null],
  [null, null, 'Titular', 'Saldo disponible'],
  [null, null, 'EMPRESA DE PRUEBA SL', '1.000,00 EUR'],
  [],
  [null, null, 'Cuenta', 'Retenciones'],
  [null, null, 'ES00 0049 0000 00 0000000000', '0,00 EUR'],
  ['Movimientos Fecha desde 01/11/2026'],
  ['Fecha Operación', 'Fecha Valor', 'Concepto', 'Importe', 'Divisa', 'Saldo', 'Divisa', 'Código'],
  [
    '09/12/2026',
    '06/12/2026',
    'Compra Deepseek, Hong Kong, Tarjeta 4111111111111111 , Comision 59,24',
    -2034.02,
    'EUR',
    3965.98,
    'EUR',
    '136',
  ],
  [
    '09/12/2026',
    '09/12/2026',
    'Transferencia De Stripe, Concepto Red Opositor.',
    3000,
    'EUR',
    6000,
    'EUR',
    '071',
  ],
  [
    '12/11/2026',
    '12/11/2026',
    'Transferencia Inmediata De Ana Pérez, Concepto Capital Social',
    3000,
    'EUR',
    3000,
    'EUR',
    '071',
  ],
];

describe('parseStatement', () => {
  it('reads N26 CSV exports with one account per row', () => {
    const statement = parseStatement(Buffer.from(N26_CSV));
    expect(statement.format).toBe('n26');
    expect(statement.rows).toHaveLength(3);
    expect(statement.rows[0]).toMatchObject({
      date: '2026-12-09',
      merchant: 'LM TAMARACEITE',
      amount: -7.49,
      account: { bank: 'N26', externalName: 'Cuenta Autónomos' },
    });
    expect(statement.rows[1]?.description).toBe('Lo que me debes de Mercadona, gracias');
    expect(statement.rows[2]?.merchant).toBe('Unknown Merchant');
  });

  it('reads Santander xlsx exports with the account IBAN and holder', () => {
    const statement = parseStatement(buildXlsx(santanderRows));
    expect(statement.format).toBe('santander');
    expect(statement.balance).toBe(3965.98);
    expect(statement.rows).toHaveLength(3);
    expect(statement.rows[0]).toMatchObject({
      date: '2026-12-09',
      merchant: 'Deepseek',
      amount: -2034.02,
      description: 'Compra Deepseek, Hong Kong, Comision 59,24',
      account: {
        bank: 'Santander',
        iban: 'ES0000490000000000000000',
        holder: 'EMPRESA DE PRUEBA SL',
      },
    });
    expect(statement.rows[2]).toMatchObject({
      date: '2026-11-12',
      merchant: 'Ana Pérez',
      description: 'Capital Social',
    });
  });

  it('rejects files from unknown banks', () => {
    expect(() => parseStatement(Buffer.from('fecha;importe\n01/01/2026;3'))).toThrow(
      UnsupportedStatementError
    );
    expect(() => parseStatement(buildXlsx([['Date', 'Amount']]))).toThrow(
      UnsupportedStatementError
    );
  });
});

describe('splitSantanderConcept', () => {
  it.each([
    ['Transferencia De Stripe, Concepto Red Opositor.', 'Stripe', 'Red Opositor'],
    ['Transferencia De Eim Soluciones Digitales Sl, .', 'Eim Soluciones Digitales Sl', ''],
    [
      'Transferencia Inmediata De Bisnes Promocion Y Venta 2016, S.l., Concepto Pago Fra Aa 1/2026',
      'Bisnes Promocion Y Venta 2016, S.l.',
      'Pago Fra Aa 1/2026',
    ],
    [
      'Transferencia Inmediata A Favor De Like It Consulting S. Coop. And. Concepto Asesoramiento Fiscal',
      'Like It Consulting S. Coop. And.',
      'Asesoramiento Fiscal',
    ],
    [
      'Compra Internet En Online Canarias, San Cristobales, Tarj. :*144509',
      'Online Canarias',
      'Compra Internet En Online Canarias, San Cristobales',
    ],
  ])('splits %s', (concept, merchant, description) => {
    expect(splitSantanderConcept(concept)).toEqual({ merchant, description });
  });
});
