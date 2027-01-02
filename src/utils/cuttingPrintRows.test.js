// What the cutting room's printed documents list and add up (U267).
//   npx vitest run src/utils/cuttingPrintRows.test.js
import { describe, test, expect } from 'vitest';
import { panelChallanRows, processReceiptRows, bundleIssueNoteRows, bundleTicket } from './cuttingPrintRows';

describe('the delivery challan lines', () => {
  test('lists each panel line sent, in pieces, and totals them', () => {
    const issue = {
      lines: [
        { panel: 'Front', size: 'M', color: 'Navy', issueQty: 120 },
        { panel: 'Back', size: 'L', color: 'Navy', issueQty: 80 },
      ],
    };
    expect(panelChallanRows(issue)).toEqual({
      rows: [
        { no: 1, colour: 'Navy', panel: 'Front', size: 'M', qty: 120, unit: 'Pcs' },
        { no: 2, colour: 'Navy', panel: 'Back', size: 'L', qty: 80, unit: 'Pcs' },
      ],
      hasColour: true,
      totalQty: 200,
    });
  });

  test('leaves out a line nothing was sent on, and a missing colour blank', () => {
    const { rows, hasColour, totalQty } = panelChallanRows({
      lines: [{ panel: 'Sleeve', size: 'S', issueQty: 0 }, { panel: 'Sleeve', size: 'M', issueQty: '40' }],
    });
    expect(rows).toEqual([{ no: 1, colour: '', panel: 'Sleeve', size: 'M', qty: 40, unit: 'Pcs' }]);
    expect(hasColour).toBe(false);
    expect(totalQty).toBe(40);
  });

  test('an issue without lines prints no rows', () => {
    expect(panelChallanRows(null)).toEqual({ rows: [], hasColour: false, totalQty: 0 });
  });
});

describe('the receipt lines', () => {
  const ret = {
    lines: [
      { panelIssueLineId: 7, panel: 'Front', size: 'M', issuedQty: 120, returnQty: 115, rejectedQty: 2, shortfallReason: 'LOST', shortfallQty: 3 },
      { panelIssueLineId: 8, panel: 'Back', size: 'L', issuedQty: 80, returnQty: 80, rejectedQty: 0, remarks: 'ok' },
    ],
  };

  test('names the colour shown on screen and the shortfall reason, and totals every column', () => {
    const out = processReceiptRows(ret, {
      colourOf: (id) => ({ 7: 'Navy', 8: 'Navy' }[id]),
      reasonLabel: (code) => ({ LOST: 'Lost at vendor' }[code]),
    });
    expect(out.rows[0]).toEqual({
      no: 1, colour: 'Navy', panel: 'Front', size: 'M', withVendor: 120, good: 115, rejected: 2, short: 3, reason: 'Lost at vendor', remarks: '',
    });
    expect(out.rows[1]).toMatchObject({ short: 0, reason: '', remarks: 'ok' });
    expect(out.hasColour).toBe(true);
    expect(out.totals).toEqual({ withVendor: 200, good: 195, rejected: 2, short: 3 });
  });

  test('works the shortfall out when the server gives none, and keeps an unknown reason code as it is', () => {
    const out = processReceiptRows({
      lines: [{ panelIssueLineId: 1, panel: 'Front', size: 'S', issuedQty: 50, returnQty: 40, rejectedQty: 4, shortfallReason: 'DAMAGED' }],
    }, { reasonLabel: () => undefined });
    expect(out.rows[0]).toMatchObject({ colour: '', short: 6, reason: 'DAMAGED' });
    expect(out.hasColour).toBe(false);
  });
});

describe('the bundle issue note lines', () => {
  test('lists the bundles in bundle order and totals pieces per size and overall', () => {
    const out = bundleIssueNoteRows([
      { bundleNo: 3, size: 'M', qty: 30, range: '61-90' },
      { bundleNo: 1, size: 'S', qty: 30, range: '1-30' },
      { bundleNo: 2, size: 'S', qty: 30, range: '31-60' },
    ]);
    expect(out.rows.map((r) => r.bundle)).toEqual(['B-1', 'B-2', 'B-3']);
    expect(out.rows[0]).toEqual({ no: 1, bundle: 'B-1', size: 'S', qty: 30, range: '1-30' });
    expect(out.bySize).toEqual([{ size: 'S', bundles: 2, qty: 60 }, { size: 'M', bundles: 1, qty: 30 }]);
    expect(out.totalBundles).toBe(3);
    expect(out.totalPcs).toBe(90);
  });

  test('no bundles print an empty note', () => {
    expect(bundleIssueNoteRows(undefined)).toEqual({ rows: [], bySize: [], totalBundles: 0, totalPcs: 0 });
  });
});

describe('the bundle ticket', () => {
  const po = { cutPoNo: 'CPO/26-27/0007', styleNo: 'ST-2201', color: 'Navy' };

  test('carries the bundle number, its facts and the documented QR layout from the bundle itself', () => {
    const t = bundleTicket({ id: 501, bundleNo: 12, size: 'M', qty: 30, range: '331-360' }, po);
    expect(t.label).toBe('B-12');
    expect(t.qr).toBe('501|ST-2201|M|Navy|30||CPO/26-27/0007');
    expect(t.facts).toEqual([
      ['Style', 'ST-2201'], ['Colour', 'Navy'], ['Size', 'M'], ['Pieces', '30'], ['Serials', '331-360'], ['Cut PO', 'CPO/26-27/0007'],
    ]);
  });

  test("never stamps today's date, and a Cut PO it cannot find leaves its fields empty", () => {
    const t = bundleTicket({ id: 9, bundleNo: 1, size: 'S', qty: 20, range: '1-20' }, undefined);
    expect(t.qr).toBe('9||S||20||');
    expect(t.facts.find(([k]) => k === 'Cut PO')[1]).toBe('');
  });
});
