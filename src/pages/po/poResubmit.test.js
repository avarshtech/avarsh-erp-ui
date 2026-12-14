import { describe, test, expect } from 'vitest';
import { poChangedSinceSnapshot } from './poResubmit';

// The API's version snapshot: a PurchaseOrderDTO as it stood at the last submit (numbers as the API
// writes them, an intra-state line split into CGST and SGST halves).
const snapshot = () => ({
  supplierId: 7,
  poDate: '2026-10-05',
  deliveryDate: '2026-11-20',
  termsConditionsId: 3,
  deliveryBranchId: 2,
  remarks: null,
  poType: 'Regular',
  orderReferences: [{ orderId: 41, orderNo: 'SG/26-27/1041' }],
  lineItems: [{
    itemId: 11, variantId: 110, description: 'Cotton Lycra', quantity: 100.0, unitPrice: 180.0,
    cgst: 2.5, sgst: 2.5, igst: null,
    processingStages: [{ stageName: 'Dyeing', completionDate: '2026-10-20', isCompleted: true, completedBy: 'Store' }],
  }],
});

// The payload the form builds for the same PO, unchanged.
const payload = () => ({
  supplierId: 7,
  poDate: '2026-10-05',
  deliveryDate: '2026-11-20',
  termsConditionsId: 3,
  deliveryBranchId: 2,
  remarks: '',
  poType: 'Regular',
  orderReferences: [{ orderId: 41, orderNo: 'SG/26-27/1041' }],
  lineItems: [{
    itemId: 11, variantId: 110, description: 'Cotton Lycra', quantity: 100, unitPrice: 180,
    cgst: 2.5, sgst: 2.5, igst: null,
    processingStages: [{ stageName: 'Dyeing', completionDate: '2026-10-20' }],
  }],
});

describe('poChangedSinceSnapshot', () => {
  test('an unchanged PO is unchanged, whatever the number formats and blank remarks', () => {
    expect(poChangedSinceSnapshot(payload(), snapshot())).toBe(false);
  });

  test('no snapshot counts as changed', () => {
    expect(poChangedSinceSnapshot(payload(), null)).toBe(true);
  });

  // U166: these were not compared, so a PO changed only here counted as unchanged
  test.each([
    ['the PO date', (p) => { p.poDate = '2026-10-06'; }],
    ['the T&C', (p) => { p.termsConditionsId = 4; }],
    ['the delivery branch', (p) => { p.deliveryBranchId = 5; }],
    ['a line GST %', (p) => { p.lineItems[0].cgst = 6; p.lineItems[0].sgst = 6; }],
    ['a stage target date', (p) => { p.lineItems[0].processingStages[0].completionDate = '2026-10-25'; }],
    ['an added stage', (p) => { p.lineItems[0].processingStages.push({ stageName: 'Printing', completionDate: '2026-10-28' }); }],
  ])('%s is a change', (_, edit) => {
    const p = payload();
    edit(p);
    expect(poChangedSinceSnapshot(p, snapshot())).toBe(true);
  });

  test.each([
    ['the supplier', (p) => { p.supplierId = 8; }],
    ['the delivery date', (p) => { p.deliveryDate = '2026-11-21'; }],
    ['the remarks', (p) => { p.remarks = 'Confirm price'; }],
    ['the orders named', (p) => { p.orderReferences = [{ orderId: 42 }]; }],
    ['a quantity', (p) => { p.lineItems[0].quantity = 90; }],
    ['a unit price', (p) => { p.lineItems[0].unitPrice = 175; }],
    ['a description', (p) => { p.lineItems[0].description = 'Cotton Lycra 60s'; }],
    ['a variant', (p) => { p.lineItems[0].variantId = 111; }],
    ['a removed line', (p) => { p.lineItems = []; }],
  ])('%s is still a change', (_, edit) => {
    const p = payload();
    edit(p);
    expect(poChangedSinceSnapshot(p, snapshot())).toBe(true);
  });

  test('the same GST as IGST instead of CGST + SGST halves is the same rate', () => {
    const p = payload();
    Object.assign(p.lineItems[0], { cgst: null, sgst: null, igst: 5 });
    expect(poChangedSinceSnapshot(p, snapshot())).toBe(false);
  });

  test('a date the snapshot holds as [y, m, d] compares as that day', () => {
    const s = snapshot();
    s.poDate = [2026, 10, 5];
    expect(poChangedSinceSnapshot(payload(), s)).toBe(false);
  });
});
