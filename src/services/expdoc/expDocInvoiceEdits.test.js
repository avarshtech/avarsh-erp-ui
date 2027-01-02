// Node-only: what an export invoice form's edits change — the header, the rates, the HS codes.
//   npx vitest run src/services/expdoc/expDocInvoiceEdits.test.js
import { describe, test, expect } from 'vitest';
import { invoiceEdits, HEADER_FIELDS } from './expDocInvoiceEdits.js';

const inv = {
  id: 77,
  invoiceDate: '2026-12-01',
  reference: null,
  igstRatePct: 12,
  charges: { discount: { enabled: true, mode: 'PERCENT', value: 0 }, freight: { enabled: true, value: 0 } },
  totalsOverride: null,
  lines: [{ id: 400, rate: 8.8667, hsCode: '61051000' }, { id: 401, rate: null, hsCode: null }],
};

describe('an invoice draft\'s edits', () => {
  test('nothing changed: no header, no rates, no HS codes', () => {
    expect(invoiceEdits(inv, {})).toEqual({ header: false, rates: [], hsCodes: [] });
    expect(invoiceEdits(inv, { ...inv })).toEqual({ header: false, rates: [], hsCodes: [] });
  });

  test('any header field changed sends the header; an equal value typed again does not', () => {
    expect(invoiceEdits(inv, { reference: 'LC 4471' }).header).toBe(true);
    expect(invoiceEdits(inv, { charges: { ...inv.charges, freight: { enabled: true, value: 120 } } }).header).toBe(true);
    expect(invoiceEdits(inv, { invoiceDate: '2026-12-01', igstRatePct: 12 }).header).toBe(false);
    expect(invoiceEdits(inv, { reference: undefined }).header).toBe(false);
    // The lines are not the header
    expect(invoiceEdits(inv, { lines: inv.lines }).header).toBe(false);
    expect(HEADER_FIELDS).toContain('totalsOverride');
  });

  test('the rates changed, a cleared one going back to the order\'s price; the HS codes changed, a blank one cleared', () => {
    const edits = invoiceEdits(inv, {
      lines: [
        { id: 400, rate: '9.00', hsCode: ' 61059000 ' },
        { id: 401, rate: 9.1, hsCode: '' },
        // A line the invoice does not have is not sent
        { id: 999, rate: 5, hsCode: '6109' },
      ],
    });
    expect(edits.rates).toEqual([{ lineId: 400, rate: 9 }, { lineId: 401, rate: 9.1 }]);
    expect(edits.hsCodes).toEqual([{ lineId: 400, hsCode: '61059000' }]);

    expect(invoiceEdits(inv, { lines: [{ id: 400, rate: null, hsCode: '61051000' }] }).rates)
      .toEqual([{ lineId: 400, rate: null }]);
    expect(invoiceEdits(inv, { lines: [{ id: 400, rate: 8.8667, hsCode: '' }] }).hsCodes)
      .toEqual([{ lineId: 400, hsCode: null }]);
  });
});
