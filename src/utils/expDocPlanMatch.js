/**
 * The buyer's plan against what was packed (owner, 2026-10-09: the buyer's packing list
 * sometimes fixes the carton breakdown). A plan row is a carton range in the BUYER's
 * numbers, for one PO, with what each carton should hold. Pure.
 *
 * Per plan row: PACKED (every carton packed as planned), PARTLY_PACKED (some not yet),
 * DIFFERS (packed, but holding something else), NOT_PACKED, or NOT_SHIPPING (marked so,
 * with a reason, when the shipment goes short).
 *
 * The server matches a list's plans (erp-purchase exportdoc/rules/PlanMatch) and sends each plan row's status and
 * each PO's chip. The browser keeps the status names and labels, and the range helpers Carton Packing's "Pack as
 * plan" uses. Its copy of the matching itself was retired after Export Docs Phase 8; the cases the server's port
 * was proven with stay in the API's parity fixtures (expDocPlanMatch.retired.json).
 */
import { mergeRanges, formatRanges } from './expDocCalc';

export const PLAN_STATUS = {
  PACKED: 'PACKED', PARTLY_PACKED: 'PARTLY_PACKED', DIFFERS: 'DIFFERS', NOT_PACKED: 'NOT_PACKED', NOT_SHIPPING: 'NOT_SHIPPING',
};

export const PLAN_STATUS_LABELS = {
  [PLAN_STATUS.PACKED]: 'Packed',
  [PLAN_STATUS.PARTLY_PACKED]: 'Partly packed',
  [PLAN_STATUS.DIFFERS]: 'Differs',
  [PLAN_STATUS.NOT_PACKED]: 'Not packed',
  [PLAN_STATUS.NOT_SHIPPING]: 'Not shipping',
};

/** Ranges of `a` not in `b`. */
export const subtractRanges = (a, b) => {
  const cut = mergeRanges(b);
  return mergeRanges(a).flatMap((r) => {
    let pieces = [{ ...r }];
    cut.forEach((c) => {
      pieces = pieces.flatMap((p) => {
        if (c.to < p.from || c.from > p.to) return [p];
        const out = [];
        if (c.from > p.from) out.push({ from: p.from, to: c.from - 1 });
        if (c.to < p.to) out.push({ from: c.to + 1, to: p.to });
        return out;
      });
    });
    return pieces;
  });
};

/**
 * Carton Packing rows for planned ranges still to pack: the plan's contents and PO, and
 * the BUYER's carton numbers, so the list prints them as planned. Weights and dimensions
 * come along when the plan has them; the packer enters the real ones.
 */
export const rowsToPack = (planRow, ranges, nextId) => ranges.map((r) => ({
  ...planRow,
  id: nextId(),
  cartonFrom: r.from,
  cartonTo: r.to,
  notShipping: undefined,
  poKey: undefined,
  completionFlag: false,
}));

export const rangesText = (ranges) => formatRanges(ranges);
