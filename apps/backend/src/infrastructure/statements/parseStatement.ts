import { isN26Csv, parseN26Csv } from './n26';
import { isSantanderSheet, parseSantanderSheet } from './santander';
import { isZip, readFirstSheet } from './xlsx';
import { ParsedStatement, UnsupportedStatementError } from './types';

export function parseStatement(buffer: Buffer): ParsedStatement {
  if (isZip(buffer)) {
    const rows = readFirstSheet(buffer);
    if (isSantanderSheet(rows)) return parseSantanderSheet(rows);
    throw new UnsupportedStatementError(
      'Unrecognized spreadsheet: supported banks are N26 (CSV) and Santander (XLSX)'
    );
  }
  const text = buffer.toString('utf8');
  if (isN26Csv(text)) return parseN26Csv(text);
  throw new UnsupportedStatementError(
    'Unrecognized file: supported banks are N26 (CSV) and Santander (XLSX)'
  );
}
