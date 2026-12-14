// The cutting room's printed documents carry what a job-work challan, a receipt, an issue note and a bundle
// ticket need, print every value as text, and leave blank what no record holds (U267).
//   npx vitest run src/utils/cuttingRoomPrints.test.js
import { describe, test, expect } from 'vitest';
import { panelChallanHtml, processReceiptHtml, bundleIssueNoteHtml } from './cuttingRoomPrints';
import { bundleTicketHtml } from './bundleTicketPrint';

const XSS = '<img src=x onerror=alert(1)>';
const org = { organisationName: 'Sristi Apparels', gstin: '33ABCDE1234F1Z5', city: 'Tiruppur' };
const cutPo = { cutPoNo: 'CPO/26-27/0007', orderNo: 'SG/1042', styleNo: 'ST-2201', buyer: 'Zara', color: 'Navy', unitName: 'Unit 1' };

describe('the delivery challan for panels sent on job work', () => {
  const issue = {
    panelPoNo: 'CPI/26-27/0003', issueDate: '2026-12-14', processName: 'Panel Printing', vendorName: 'Bright Printers',
    cuttingPoNo: 'CPO/26-27/0007', jobWorkPoNo: 'CPP/26-27/0002', expectedReturnDate: '2026-12-20',
    lines: [{ panel: 'Front', size: 'M', color: 'Navy', issueQty: 120 }, { panel: 'Back', size: 'M', color: 'Navy', issueQty: 80 }],
  };

  test('names the challan, both parties, the purpose, the order and the panels with their total', () => {
    const html = panelChallanHtml({ issue, cutPo, org });
    ['Delivery Challan · For Job Work', 'CPI/26-27/0003', '14-Dec-2026', 'For job work', 'Bright Printers', 'Sristi Apparels',
      'GSTIN: 33ABCDE1234F1Z5', 'Unit: Unit 1', 'SG/1042', 'ST-2201', 'CPP/26-27/0002', 'Panel Printing', 'Front', 'Back', '200',
      'Received by (job worker)', 'Authorised signatory'].forEach((text) => expect(html).toContain(text));
  });

  test("prints no job worker's GSTIN it does not have", () => {
    const html = panelChallanHtml({ issue, cutPo, org });
    expect(html.match(/GSTIN: /g)).toHaveLength(2); // the company's, in the header band and the From card
  });

  test('prints markup typed into a record as text', () => {
    const html = panelChallanHtml({ issue: { ...issue, vendorName: XSS, lines: [{ panel: XSS, size: 'M', issueQty: 5 }] }, cutPo, org });
    expect(html).not.toContain(XSS);
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
});

describe('the receipt for panels back from the job worker', () => {
  test('lists what came back good, rejected and still short, with the vendor DC', () => {
    const html = processReceiptHtml({
      ret: {
        returnDcNo: 'CPR/26-27/0004', returnDate: '2026-12-14', vendorDcNo: 'BP-DC-77', panelPoNo: 'CPI/26-27/0003',
        processName: 'Panel Printing', cuttingPoNo: 'CPO/26-27/0007', issueStatus: 'PARTIALLY_RETURNED',
        lines: [{ panelIssueLineId: 7, panel: 'Front', size: 'M', issuedQty: 120, returnQty: 110, rejectedQty: 4, shortfallReason: 'LOST', shortfallQty: 6 }],
      },
      issue: { vendorName: 'Bright Printers', jobWorkPoNo: 'CPP/26-27/0002' },
      org,
      colourOf: () => 'Navy',
      reasonLabel: () => 'Lost at vendor',
    });
    ['Receipt · Panels from Job Work', 'CPR/26-27/0004', 'BP-DC-77', 'Bright Printers', 'Navy', 'Lost at vendor', 'Partially Returned',
      '>110<', '>4<', '>6<'].forEach((text) => expect(html).toContain(text));
  });
});

describe('the bundle issue note', () => {
  test('lists the bundles, the pieces per size and the Work Order they went to', () => {
    const html = bundleIssueNoteHtml({
      issue: { issueNo: 'CBI/26-27/0010', issueDate: '2026-12-14', cuttingPoNo: 'CPO/26-27/0007', workOrderNo: 'WO/26-27/0005' },
      bundles: [{ bundleNo: 2, size: 'M', qty: 30, range: '31-60' }, { bundleNo: 1, size: 'S', qty: 30, range: '1-30' }],
      cutPo,
      org,
    });
    ['Bundle Issue Note · Cutting to Sewing', 'CBI/26-27/0010', 'Work Order WO/26-27/0005', 'B-1', 'B-2', '31-60',
      'Size S · 1 bundle', '2 bundles · 60 pcs', 'Received by (sewing)'].forEach((text) => expect(html).toContain(text));
    expect(html.indexOf('B-1')).toBeLessThan(html.indexOf('B-2'));
  });
});

describe('the bundle ticket', () => {
  test("prints the bundle number large with a real QR of the bundle's own data", () => {
    const html = bundleTicketHtml({ id: 501, bundleNo: 12, size: 'M', qty: 30, range: '331-360' }, cutPo);
    expect(html).toContain('<div class="bundle">B-12</div>');
    expect(html).toContain('<svg');
    expect(html).toContain('title="501|ST-2201|M|Navy|30||CPO/26-27/0007"');
    expect(html).toContain('size: 70mm 40mm');
  });

  test('prints markup in a record as text', () => {
    const html = bundleTicketHtml({ id: 1, bundleNo: 1, size: XSS, qty: 1, range: '1-1' }, cutPo);
    expect(html).not.toContain(XSS);
  });
});
