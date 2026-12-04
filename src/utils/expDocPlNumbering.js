/**
 * The carton numbers a packing list PRINTS (owner, 2026-10-09/10), by the buyer's rule:
 *   CONTINUE  — one series over the whole list, from its first carton number;
 *   PER_PO    — every buyer PO starts at 1 (a PO covering two styles continues across both);
 *   PER_STYLE — every style (order) starts at 1.
 *
 * The server numbers a list's cartons (erp-purchase exportdoc/rules/PlNumbering) and gives every row its printed
 * numbers and its numbering group. The browser keeps the rule names for the numbering bar, and the rows by group
 * for Carton Packing's own check (expDocValidation). Its copy of the numbering itself was retired after Export Docs
 * Phase 8; the cases the server's port was proven with stay in the API's parity fixtures
 * (expDocPlNumbering.retired.json).
 */

export const NUMBERING = { CONTINUE: 'CONTINUE', PER_PO: 'PER_PO', PER_STYLE: 'PER_STYLE' };

export const NUMBERING_LABELS = {
  [NUMBERING.CONTINUE]: 'Continue across the shipment',
  [NUMBERING.PER_PO]: 'Restart for each buyer PO',
  [NUMBERING.PER_STYLE]: 'Restart for each style',
};

/** Rows of a list by their numbering group, each group in carton order. Rows without a group are one group. */
export const rowsByGroup = (rows) => {
  const out = new Map();
  (rows || []).forEach((r) => {
    const g = r.numberGroup ?? '_';
    if (!out.has(g)) out.set(g, []);
    out.get(g).push(r);
  });
  out.forEach((list) => list.sort((a, b) => (a.cartonFrom || 0) - (b.cartonFrom || 0)));
  return out;
};
