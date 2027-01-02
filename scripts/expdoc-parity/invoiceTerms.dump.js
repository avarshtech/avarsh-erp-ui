// Parity fixtures for src/utils/expDocInvoiceTerms.js -> erp-purchase InvoiceTerms and InvoiceFx (README.md).
//   npx vitest run --config scripts/expdoc-parity/vitest.config.js
//
// The browser keeps only how an invoice's exchange rate reads on screen. Its stale-rate warning counts days against
// CUSTOMS_RATE_STALE_DAYS, which must keep matching InvoiceFx's, so the constant keeps its case here. The terms rules
// (termsByOrder, ordersOfPls, resolveInvoiceTerms, latestOfBuyer, hsCodeOfOrder) were retired after Export Docs
// Phase 8: their cases stay in the API's frozen expDocInvoiceTerms.retired.json.
import { test, expect } from 'vitest';
import * as terms from '../../src/utils/expDocInvoiceTerms.js';
import { writeFixtures } from './writeFixtures.js';

// The constant CUSTOMS_RATE_STALE_DAYS is recorded through an adapter of its own name.
const CUSTOMS_RATE_STALE_DAYS = function CUSTOMS_RATE_STALE_DAYS() {
  return terms.CUSTOMS_RATE_STALE_DAYS;
};
const API = { ...terms, CUSTOMS_RATE_STALE_DAYS };

const NOT_PORTED = {
  invoiceFxStatus: 'screen wording (tag, colour, tooltip, warning) for the exchange rate; the server returns the rate fields and the screen words them',
};

const CASES = [
  { id: 'CUSTOMS_RATE_STALE_DAYS/constant', fn: CUSTOMS_RATE_STALE_DAYS, args: [] },
];

test('expDocInvoiceTerms parity fixtures', () => {
  const { count } = writeFixtures('expDocInvoiceTerms', CASES, { api: API, notPorted: NOT_PORTED });
  expect(count).toBe(CASES.length);
});
