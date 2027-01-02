import { describe, expect, it } from 'vitest';
import { revisionChanges } from './cutPanelPoRevision';

const line = (key, patch = {}) => ({ key, cprNo: 'CPR-1', colorName: 'Navy', size: 'M', poQty: 100, uom: 'PCS', billingQty: null, rate: 2, ...patch });
const doc = {
  otherCharges: 0, requiredDeliveryDate: '2026-12-20', paymentTerms: '30 days', vendor: { id: 1 }, returnTo: 'CUTTING',
  lines: [line('L1'), line('L2', { size: 'L' })],
};

describe('revisionChanges (an amendment against the live Cut Panel PO)', () => {
  it('names each changed amendable header field, with its before and after', () => {
    const rev = { ...doc, requiredDeliveryDate: '2026-12-28', paymentTerms: '45 days', lines: doc.lines };
    expect(revisionChanges(doc, rev)).toEqual([
      { field: 'Expected delivery date', from: '2026-12-20', to: '2026-12-28' },
      { field: 'Payment terms', from: '30 days', to: '45 days' },
    ]);
  });

  it('ignores fields an amendment cannot change', () => {
    const rev = { ...doc, vendor: { id: 2 }, returnTo: 'STORES', lines: doc.lines };
    expect(revisionChanges(doc, rev)).toEqual([]);
  });

  it('names a changed line by requirement, colour and size', () => {
    const rev = { ...doc, lines: [line('L1', { poQty: 120 }), line('L2', { size: 'L', rate: 2.5 })] };
    expect(revisionChanges(doc, rev)).toEqual([
      { field: 'CPR-1 Navy M — PO qty', from: 100, to: 120 },
      { field: 'CPR-1 Navy L — Rate', from: 2, to: 2.5 },
    ]);
  });
});
