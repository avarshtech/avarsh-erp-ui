// An export that stops at the API's 10,000-row cap says so (U321).
//   npx vitest run src/pages/reports/reportExport.test.js
import { describe, test, expect } from 'vitest';
import {
  MAX_EXPORT_ROWS, cappedExportText, exportCutOf, exportWarning, rowsKey, rowsLeftOut,
} from './reportExport';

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

test('without a total the warning says only that more rows matched', () => {
  expect(cappedExportText(null, 5000)).toBe('Only the first 5,000 rows were exported; more rows matched. Narrow the filters to export the rest.');
});

describe('exportCutOf', () => {
  test('reads the X-Export headers from a plain object, whose names are lower case', () => {
    expect(exportCutOf({ 'x-export-truncated': 'true', 'x-export-rows': '10000', 'x-export-row-limit': '10000' }))
      .toEqual({ truncated: true, rows: 10000, rowLimit: 10000 });
  });

  test('reads them through get() when the headers are AxiosHeaders', () => {
    const h = { 'X-Export-Truncated': 'false', 'X-Export-Rows': '12' };
    expect(exportCutOf({ get: (name) => h[name] })).toEqual({ truncated: false, rows: 12, rowLimit: null });
  });

  test('is null when the API sends no X-Export headers', () => {
    expect(exportCutOf({ 'content-type': 'text/csv' })).toBeNull();
    expect(exportCutOf(undefined)).toBeNull();
  });
});

describe('exportWarning', () => {
  const last = { key: rowsKey(run), total: 14200 };

  test('the API saying the file is whole wins over a stale Generate total', () => {
    expect(exportWarning({ truncated: false, rows: 9000, rowLimit: 10000 }, last, rowsKey(run))).toBeNull();
  });

  test('a cut file names the API cap and, when the last Generate asked for the same rows, its total', () => {
    const cut = { truncated: true, rows: 5000, rowLimit: 5000 };
    expect(exportWarning(cut, last, rowsKey(run))).toBe('Only the first 5,000 of 14,200 rows were exported. Narrow the filters to export the rest.');
    expect(exportWarning(cut, null, rowsKey(run))).toBe('Only the first 5,000 rows were exported; more rows matched. Narrow the filters to export the rest.');
  });

  test('without the headers the last Generate decides, as before', () => {
    expect(exportWarning(null, last, rowsKey(run))).toBe(cappedExportText(14200));
    expect(exportWarning(null, { key: rowsKey(run), total: 12 }, rowsKey(run))).toBeNull();
    expect(exportWarning(null, null, rowsKey(run))).toBeNull();
  });
});
