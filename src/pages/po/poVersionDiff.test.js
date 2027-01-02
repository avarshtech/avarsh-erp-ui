import { describe, test, expect } from 'vitest';
import { poVersionChanges } from './poVersionDiff';

// Two submitted versions as the API returns them: { snapshot } holds a PurchaseOrderDTO.
const line = (over) => ({
  id: 501, itemId: 11, variantId: 110, variantCode: 'CL-RED', itemCode: 'CL', quantity: 100.0, unitPrice: 180.0, ...over,
});
const version = (over = {}, lines = [line()]) => ({
  snapshot: {
    supplierName: 'Sri Fabrics', poDate: '2026-10-05', deliveryDate: '2026-11-20', grandTotal: 18900,
    termsConditionsId: 3, termsConditionsTitle: 'Standard', remarks: null, lineItems: lines, ...over,
  },
});

describe('poVersionChanges', () => {
  test('identical versions, or a missing one, have no changes', () => {
    expect(poVersionChanges(version(), version())).toEqual([]);
    expect(poVersionChanges(version(), null)).toEqual([]);
    expect(poVersionChanges({ snapshot: null }, version())).toEqual([]);
  });

  test("a line whose variant was swapped is a change, though the header and line count are not (U213)", () => {
    const changes = poVersionChanges(version({}, [line({ variantId: 111, variantCode: 'CL-BLU' })]), version());
    expect(changes).toEqual(['Item: CL-RED → CL-BLU']);
  });

  test('a line is matched by id, so its quantity and rate changes are named', () => {
    const prev = version({}, [line(), line({ id: 502, variantId: 120, variantCode: 'TH-BLK', quantity: 5, unitPrice: 40 })]);
    const cur = version({}, [line({ id: 502, variantId: 120, variantCode: 'TH-BLK', quantity: 6, unitPrice: 40 }), line({ unitPrice: 175 })]);
    expect(poVersionChanges(cur, prev)).toEqual(['TH-BLK: qty 5 → 6', 'CL-RED: rate ₹ 180.00 → ₹ 175.00']);
  });

  test('added and removed lines are listed with the count', () => {
    const cur = version({}, [line({ id: 503, variantCode: 'BTN-01', variantId: 130 })]);
    expect(poVersionChanges(cur, version())).toEqual(['Added BTN-01', 'Removed CL-RED']);
    const two = version({}, [line(), line({ id: 504, variantCode: 'LBL-02', variantId: 140 })]);
    expect(poVersionChanges(two, version())).toEqual(['Items: 1 → 2', 'Added LBL-02']);
  });

  test('lines without ids are matched by position', () => {
    const prev = version({}, [line({ id: null })]);
    const cur = version({}, [line({ id: null, quantity: 120 })]);
    expect(poVersionChanges(cur, prev)).toEqual(['CL-RED: qty 100 → 120']);
  });

  test('the header: supplier, PO and delivery dates, total, T&C and remarks', () => {
    const cur = version({
      supplierName: 'Kumar Mills', poDate: '2026-10-06', deliveryDate: [2026, 11, 25], grandTotal: 19000,
      termsConditionsId: 4, termsConditionsTitle: 'Export', remarks: 'Rush',
    });
    expect(poVersionChanges(cur, version())).toEqual([
      'Supplier: Sri Fabrics → Kumar Mills',
      'PO Date: 2026-10-05 → 2026-10-06',
      'Delivery: 2026-11-20 → 2026-11-25',
      'Total: ₹ 18,900.00 → ₹ 19,000.00',
      'T&C: Standard → Export',
      'Remarks updated',
    ]);
  });
});
