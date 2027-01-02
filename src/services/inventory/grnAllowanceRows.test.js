/**
 * The GRN Allowance screen's rows from GET /grns/allowance-exceptions (U238): the shape the dockets already render.
 *   npx vitest run src/services/inventory/grnAllowanceRows.test.js
 */
import { describe, test, expect } from 'vitest';
import { toAllowanceRows } from './grnAllowanceRows';

const line = (over = {}) => ({
  grnLineItemId: 901, poLineItemId: 77, itemCode: 'FAB-SJ-180', description: 'Single Jersey 180',
  variantCode: 'FAB-SJ-180-NVY', variantName: 'Navy', color: 'Navy', size: 'M', width: 72, gsm: 180,
  uom: 'kg', rate: 412.5, balance: 100, receivedQty: 130, excessQty: 30, overPct: 30, allowedPct: 5,
  severity: 'high', ...over,
});

const grn = (over = {}) => ({
  id: 41, grnNumber: 'GRN-F-2026-0041', grnDate: '2026-12-20', type: 'Fabric', status: 'QC_Pending', poId: 9,
  poNumber: 'PO-2026-0009', supplier: 'Arvind Mills Ltd', buyerName: 'Zara', styleNumber: 'AV-AW26-015',
  offendingLines: [line()], ...over,
});

describe('toAllowanceRows', () => {
  test('a fabric GRN: its header as the docket reads it, its lines with width and GSM', () => {
    const [row] = toAllowanceRows([grn()]);
    expect(row).toEqual({
      id: 41, grnNumber: 'GRN-F-2026-0041', grnDate: '2026-12-20', type: 'Fabric', status: 'QC_Pending', poId: 9,
      poNumber: 'PO-2026-0009', supplier: 'Arvind Mills Ltd', buyerName: 'Zara', styleNumber: 'AV-AW26-015',
      offendingLines: [{
        lineKey: 'F-41-77', type: 'Fabric', itemCode: 'FAB-SJ-180', description: 'Single Jersey 180',
        width: 72, gsm: 180, uom: 'kg', rate: 412.5, balance: 100, receivedQty: 130, excessQty: 30,
        overPct: 30, allowedPct: 5, severity: 'high',
      }],
    });
  });

  test('a Trims GRN is Accessories, and its lines carry colour and size, not width and GSM', () => {
    const [row] = toAllowanceRows([grn({ id: 52, type: 'Trims', offendingLines: [line({ width: null, gsm: null })] })]);
    expect(row.type).toBe('Accessories');
    const [only] = row.offendingLines;
    expect(only.lineKey).toBe('A-52-77');
    expect(only.type).toBe('Accessories');
    expect(only).toMatchObject({ color: 'Navy', size: 'M' });
    expect(only).not.toHaveProperty('width');
    expect(only).not.toHaveProperty('gsm');
  });

  test('the variant code stays out, as the screen never showed it (the card shows the item code)', () => {
    const [row] = toAllowanceRows([grn()]);
    expect(row.offendingLines[0]).not.toHaveProperty('variantCode');
  });

  test('figures sent as strings become numbers; a missing rate or allowance is 0', () => {
    const [row] = toAllowanceRows([grn({ offendingLines: [line({
      rate: null, allowedPct: null, balance: '10.000', receivedQty: '12.500', excessQty: '2.500', overPct: '25.00',
    })] })]);
    expect(row.offendingLines[0]).toMatchObject({
      rate: 0, allowedPct: 0, balance: 10, receivedQty: 12.5, excessQty: 2.5, overPct: 25,
    });
  });

  test('any GRN type but Trims reads as Fabric, as adaptGRN reads it', () => {
    expect(toAllowanceRows([grn({ type: null })])[0].type).toBe('Fabric');
  });

  test('the order received is kept (newest first), and a GRN with no offending line is left out', () => {
    const rows = toAllowanceRows([grn({ id: 60 }), grn({ id: 59, offendingLines: [] }), grn({ id: 58 })]);
    expect(rows.map((r) => r.id)).toEqual([60, 58]);
  });

  test('no answer is no rows', () => {
    expect(toAllowanceRows(null)).toEqual([]);
    expect(toAllowanceRows(undefined)).toEqual([]);
  });
});
