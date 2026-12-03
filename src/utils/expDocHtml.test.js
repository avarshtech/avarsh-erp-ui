// The packing-list print's carton-number cell (F11): the server keeps a carton number it does not have
// as null, and the print shows a dash for it rather than an empty cell that reads as a printing fault.
// And the export invoice's shipment: a FINAL invoice prints the shipment its snapshot froze, the API's
// record, read as the screens read one, so it prints what its draft printed.
//   npx vitest run src/utils/expDocHtml.test.js
import { describe, test, expect } from 'vitest';
import { buildPackingListHtml, buildExportInvoiceHtml } from './expDocHtml';
import { invoiceExtraFieldsHtml } from './expDocHtmlBlocks';
import { fromApi as shipmentFromApi } from '../services/expdoc/shipmentAdapter';

const TEMPLATE = {
  docType: 'PACKING_LIST',
  identity: { showLogo: false },
  columns: [
    { key: 'ctn', label: 'CTN NO', binding: 'row.cartonRange' },
    { key: 'po', label: 'PO', binding: 'row.buyerPoNo' },
  ],
  sheets: [{ key: 'MAIN', title: 'PACKING LIST', include: ['MAIN'] }],
};

/** A draft list printing these rows in its main section. */
const listOf = (rows) => ({
  plNo: 'PKL/26-27/0001', status: 'DRAFT', template: TEMPLATE, sizes: [],
  sections: [{ key: 'MAIN', title: 'Main', rows }],
});

/** One printed carton row: its number cell, then its PO cell. */
const printedRow = (cartons, po) => `<tr><td class="v">${cartons}</td><td class="v">${po}</td></tr>`;

describe('the packing-list print: carton numbers', () => {
  test('a numbered row prints its range', () => {
    const html = buildPackingListHtml(listOf([{ cartonFrom: 1, cartonTo: 10, buyerPoNo: 'PO-1' }]));
    expect(html).toContain(printedRow('1–10', 'PO-1'));
  });

  test('a row with no carton numbers prints a dash', () => {
    const html = buildPackingListHtml(listOf([
      { cartonFrom: null, cartonTo: null, buyerPoNo: 'PO-2' },
      { cartonFrom: 5, cartonTo: null, buyerPoNo: 'PO-3' },
    ]));
    expect(html).toContain(printedRow('—', 'PO-2'));
    expect(html).toContain(printedRow('—', 'PO-3'));
  });
});

/** An invoice layout with header values bound to the shipment's derived fields. */
const INVOICE_TEMPLATE = {
  docType: 'INVOICE',
  identity: { showLogo: false },
  headerFields: [
    { key: 'orders', label: 'Orders', binding: 'shipment.orderNos' },
    { key: 'containers', label: 'Containers', binding: 'shipment.containerCount' },
  ],
};

/** The shipment as the API returns it (ShipmentDTO): bare port names beside their labels, no derived fields. */
const SHIPMENT_DTO = {
  id: 2,
  shipmentNo: 'SHP/E2E/0002',
  portOfLoading: 'Chennai',
  portOfLoadingLabel: 'Chennai (INMAA1)',
  portOfDischarge: 'Hamburg',
  portOfDischargeLabel: 'Hamburg (DEHAM)',
  orders: [{ orderId: 18, orderNo: 'ORD/INV-E2E' }],
  containerNos: ['MSCU4501234'],
};

const invoiceBase = {
  currency: 'EUR', lines: [], totals: {}, plTotals: {}, buyerName: 'Kinder Mode GmbH', template: INVOICE_TEMPLATE,
};

describe('the export-invoice print: the shipment', () => {
  test('a FINAL invoice prints its frozen shipment as the screens read it: port labels, order numbers, container count', () => {
    // A draft prints the live shipment, read through the adapter by the screen
    const draft = buildExportInvoiceHtml(
      { ...invoiceBase, status: 'DRAFT', provisionalNo: 'DRAFT-0077', finalSnapshot: null },
      { shipment: shipmentFromApi(SHIPMENT_DTO) },
    );
    // A final one prints what its snapshot froze: the API's record
    const final = buildExportInvoiceHtml({
      ...invoiceBase,
      status: 'FINAL',
      invoiceNo: 'EXP/26-27/1061',
      finalSnapshot: {
        at: '2026-12-01 10:05', by: 'Asha Raman',
        payload: { invoiceNo: 'EXP/26-27/1061', lines: [], totals: {}, plTotals: {}, template: INVOICE_TEMPLATE, shipment: SHIPMENT_DTO },
      },
    }, { shipment: { portOfLoading: 'Mumbai (INBOM1)' } });

    const fields = invoiceExtraFieldsHtml(INVOICE_TEMPLATE, { shipment: shipmentFromApi(SHIPMENT_DTO) });
    expect(fields).toContain('ORD/INV-E2E');
    for (const html of [draft, final]) {
      expect(html).toContain('Chennai (INMAA1)');
      expect(html).toContain('Hamburg (DEHAM)');
      expect(html).toContain('MSCU4501234');
      expect(html).toContain(fields);
    }
    expect(final).not.toContain('Mumbai (INBOM1)');
  });
});

/** A template's declarations: the IGST-paid line the standard layout carries, and one more. */
const DECLARING_TEMPLATE = {
  ...INVOICE_TEMPLATE,
  declarations: [
    { order: 2, code: 'ORIGIN', text: 'We declare that the goods are of Indian origin.' },
    { order: 1, code: 'IGST', text: 'SUPPLY MEANT FOR EXPORT WITH PAYMENT OF IGST' },
  ],
};
const LUT_LINE = 'SUPPLY MEANT FOR EXPORT UNDER LETTER OF UNDERTAKING WITHOUT PAYMENT OF INTEGRATED TAX '
  + '(LUT No. AD3311250012345, valid till 31-03-2027)';
/** What the server answers for that template under LUT (owner Q4): the LUT line in place of the IGST-paid one. */
const UNDER_LUT = [
  { order: 1, code: 'LUT', text: LUT_LINE },
  { order: 2, code: 'ORIGIN', text: 'We declare that the goods are of Indian origin.' },
];

describe('the export-invoice print: declarations and the signatory (Export Docs Phase 7)', () => {
  test('a draft prints the declarations the server works out for its tax mode, not the template\'s as they stand', () => {
    const html = buildExportInvoiceHtml(
      { ...invoiceBase, template: DECLARING_TEMPLATE, status: 'DRAFT', provisionalNo: 'DRAFT-0077', declarations: UNDER_LUT },
      { exporter: { signatory: 'R. Kumar' } },
    );
    expect(html).toContain(LUT_LINE);
    expect(html).not.toContain('WITH PAYMENT OF IGST');
    expect(html.indexOf('LETTER OF UNDERTAKING')).toBeLessThan(html.indexOf('Indian origin'));
    expect(html).toContain('R. Kumar');
  });

  test('a template preview, whose sample has no declarations, prints the template\'s own in their order', () => {
    const html = buildExportInvoiceHtml({ ...invoiceBase, template: DECLARING_TEMPLATE, provisionalNo: 'SAMPLE' }, { draft: true });
    expect(html).toContain('WITH PAYMENT OF IGST');
    expect(html.indexOf('WITH PAYMENT OF IGST')).toBeLessThan(html.indexOf('Indian origin'));
  });

  test('a final invoice prints the declarations and the signatory it froze, not its template\'s or the live ones', () => {
    // As the API answers a final one: its declarations are the ones its snapshot froze
    const html = buildExportInvoiceHtml({
      ...invoiceBase,
      template: DECLARING_TEMPLATE,
      status: 'FINAL',
      invoiceNo: 'EXP/26-27/1062',
      declarations: UNDER_LUT,
      finalSnapshot: {
        at: '2026-12-03 10:05',
        by: 'Asha Raman',
        payload: {
          invoiceNo: 'EXP/26-27/1062', lines: [], totals: {}, plTotals: {}, template: DECLARING_TEMPLATE,
          declarations: UNDER_LUT, exporter: { block: 'Avarsh Apparels', signatory: 'R. Kumar' },
        },
      },
    }, { exporter: { signatory: 'Someone Else' } });
    expect(html).toContain(LUT_LINE);
    expect(html).not.toContain('WITH PAYMENT OF IGST');
    expect(html).toContain('R. Kumar');
    expect(html).not.toContain('Someone Else');
  });

  test('a final invoice frozen before Phase 7 prints the declarations the server works out for it, and the live signatory', () => {
    // Its snapshot holds no signatory, and `declarations: null` (the API writes the empty field):
    // the server works them out from the frozen template and LUT, here under LUT
    const html = buildExportInvoiceHtml({
      ...invoiceBase,
      template: DECLARING_TEMPLATE,
      status: 'FINAL',
      invoiceNo: 'EXP/26-27/1050',
      declarations: UNDER_LUT,
      finalSnapshot: {
        at: '2026-12-01 10:05',
        by: 'Asha Raman',
        payload: {
          invoiceNo: 'EXP/26-27/1050', lines: [], totals: {}, plTotals: {}, template: DECLARING_TEMPLATE,
          declarations: null, exporter: { block: 'Avarsh Apparels' },
        },
      },
    }, { exporter: { signatory: 'R. Kumar' } });
    expect(html).toContain(LUT_LINE);
    expect(html).not.toContain('WITH PAYMENT OF IGST');
    expect(html).toContain('R. Kumar');
  });
});
