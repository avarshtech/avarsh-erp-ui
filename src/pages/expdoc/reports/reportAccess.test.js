// Node-only: which Export Docs report tabs a user sees (Phase 6, owner decision Q2) — the invoice register
// only with export-invoice view, the screen's order kept, and the tab shown falling back to the first one the
// user may open.
//   npx vitest run src/pages/expdoc/reports/reportAccess.test.js
import { describe, test, expect } from 'vitest';
import { reportsFor, reportShown } from './reportAccess.js';

/** The screen's seven tabs as the definitions declare their rights (reportDefinitions.jsx). */
const TABS = [
  { key: 'PACKING_STATUS' },
  { key: 'SHIPMENT_REGISTER' },
  { key: 'INVOICE_REGISTER', needs: { module: 'export-invoice', operation: 'view' } },
  { key: 'VARIANCE' },
  { key: 'CARTON_MASTER' },
  { key: 'TEMPLATE_COVERAGE' },
  { key: 'PRODUCTIVITY' },
];

/** A permission check granting `rights` ("module:operation"). */
const granting = (...rights) => (module, operation) => rights.includes(`${module}:${operation}`);

describe('the tabs a user sees', () => {
  test('with export-invoice view, all seven, in the screen\'s order', () => {
    expect(reportsFor(TABS, granting('export-packing-list:view', 'export-invoice:view')).map((r) => r.key))
      .toEqual(TABS.map((r) => r.key));
  });

  test('without it, the invoice register is left out and the others keep their order', () => {
    expect(reportsFor(TABS, granting('export-packing-list:view')).map((r) => r.key)).toEqual([
      'PACKING_STATUS', 'SHIPMENT_REGISTER', 'VARIANCE', 'CARTON_MASTER', 'TEMPLATE_COVERAGE', 'PRODUCTIVITY',
    ]);
  });

  test('a right other than view on invoices does not open the register', () => {
    expect(reportsFor(TABS, granting('export-invoice:add')).map((r) => r.key)).not.toContain('INVOICE_REGISTER');
  });

  test('the definitions themselves are handed back, not copies', () => {
    expect(reportsFor(TABS, granting())[0]).toBe(TABS[0]);
  });
});

describe('the tab shown', () => {
  const visible = reportsFor(TABS, granting('export-packing-list:view'));

  test('is the one picked while the user may open it', () => {
    expect(reportShown(visible, 'VARIANCE')).toBe(TABS[3]);
  });

  test('falls back to the first one the user may open when the picked one is hidden', () => {
    expect(reportShown(visible, 'INVOICE_REGISTER')).toBe(TABS[0]);
    expect(reportShown(visible, undefined)).toBe(TABS[0]);
  });
});
