// An export that stops at the API's 10,000-row cap says so (U321).
//   npx vitest run src/pages/reports/reportExport.test.js
import { describe, test, expect } from 'vitest';
import { MAX_EXPORT_ROWS, cappedExportText, rowsKey, rowsLeftOut } from './reportExport';

const run = { selectedFieldCodes: ['grn_no', 'supplier'], filters: { grn_date_start: '2026-04-01' } };

describe('rowsLeftOut', () => {
  test('a Generate of 14,200 rows means the same export leaves 4,200 out', () => {
    const last = { key: rowsKey(run), total: 14200 };
    expect(rowsLeftOut(last, rowsKey({ ...run }))).toBe(4200);
  });

  test('nothing is left out at or under the cap', () => {
    expect(rowsLeftOut({ key: rowsKey(run), total: MAX_EXPORT_ROWS }, rowsKey(run))).toBe(0);
    expect(rowsLeftOut({ key: rowsKey(run), total: 12 }, rowsKey(run))).toBe(0);
  });

  test('an unknown total says nothing: no Generate yet, or other fields or filters since', () => {
    expect(rowsLeftOut(null, rowsKey(run))).toBe(0);
    const last = { key: rowsKey(run), total: 14200 };
    expect(rowsLeftOut(last, rowsKey({ ...run, filters: {} }))).toBe(0);
    expect(rowsLeftOut(last, rowsKey({ ...run, selectedFieldCodes: ['grn_no'] }))).toBe(0);
  });
});

test('the warning names the cap and the total', () => {
  expect(cappedExportText(14200)).toBe('Only the first 10,000 of 14,200 rows were exported. Narrow the filters to export the rest.');
});
