// The one function of src/utils/expDocInvoiceCalc.js a live dump still calls, copied verbatim when that module's own
// dump, invoiceCalc.dump.js, was retired (Export Docs Phase 2): invoice lines and totals are the server's now, and
// expDocInvoiceCalc.json is a frozen fixture (README.md). validation.dump.js totals its invoice cases' packing lists
// with it, so the browser module can go at the switch without the validation fixture moving.
import { round } from '../../src/utils/expDocCalc.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * The PL-derived block the invoice prints read-only (§8.4 "Totals block").
 * Summed across every bound packing list, because one invoice may cover several.
 */
export const aggregatePlTotals = (plTotalsList) => (plTotalsList || []).reduce((acc, t) => ({
  cartons: acc.cartons + num(t?.cartons),
  pieces: acc.pieces + num(t?.pieces),
  netWeightKg: round(acc.netWeightKg + num(t?.netWeightKg), 3),
  grossWeightKg: round(acc.grossWeightKg + num(t?.grossWeightKg), 3),
  cbm: round(acc.cbm + num(t?.cbm), 3),
}), { cartons: 0, pieces: 0, netWeightKg: 0, grossWeightKg: 0, cbm: 0 });
