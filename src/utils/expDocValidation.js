/**
 * Export Documentation — Carton Packing's own check of one entry (PRD §14).
 *
 * The server runs the whole validation catalogue, V-01…V-21, on every packing list, invoice and
 * sticker run (erp-purchase exportdoc/validation). The browser keeps only the rules that Carton
 * Packing's check of one entry can raise. CartonPackingForm runs that check at the SAVE phase
 * on every change to the entry's cartons, and its errors hold "Mark complete" until they are
 * fixed (Save does not wait on it; a saved entry's issues are packingEntryIssues.js's):
 *   V-02 carton range overlap and V-06 structurally impossible carton data (errors), and
 *   V-07 gross weight below net (a warning; the screen reads only the errors).
 * The parity fixtures (scripts/expdoc-parity/validation.dump.js) keep them answering as the
 * server's port does. The browser's copies of the other rules and of acknowledgements were
 * retired after Export Docs Phase 8; the cases the server's port was proven with stay in the
 * API's parity fixtures (expDocValidation.retired.json).
 *
 * Policy (BR-03): ERROR blocks. WARN never blocks an authorised user — it blocks an
 * unacknowledged one, and only at a gated phase. INFO is display-only.
 */
import { SEVERITY, PHASE, PACKING_TYPE } from './expDocConstants';
import { rowsByGroup } from './expDocPlNumbering';
import {
  cartonCount, piecesPerCarton, sizeQtyPerCarton, toRanges, findRangeOverlaps, formatRanges,
} from './expDocCalc';

// ─── Findings ───────────────────────────────────────────────────────────────────

/**
 * Stable identity for a finding: the rule plus the things it points at. Survives
 * unrelated edits, so one finding is never mistaken for another.
 */
export const makeTargetKey = (code, targets = []) =>
  `${code}|${targets.map((t) => `${t.type}:${t.id}`).sort().join(',')}`;

const finding = (code, severity, title, message, targets, values, acknowledgeable = false) => ({
  code,
  severity,
  title,
  message,
  targets: targets || [],
  values: values || {},
  targetKey: makeTargetKey(code, targets),
  acknowledgeable,
  acknowledged: false,
  acknowledgement: null,
});

const rowTarget = (row) => ({
  type: 'ROW',
  id: row.id,
  label: `Cartons ${row.cartonFrom ?? '?'}-${row.cartonTo ?? '?'}`,
});

const allRows = (pl) => (pl?.sections || []).flatMap((s) => s.rows || []);

/**
 * A list's rows by numbering group (expDocPlNumbering): under a restart rule every PO or
 * style counts from 1, so carton numbers are unique only inside a group. Rows without a
 * group — Carton Packing's own check of one entry — are one group.
 */
const byGroup = (pl) => [...rowsByGroup(allRows(pl)).entries()];

// ─── Rule registry ──────────────────────────────────────────────────────────────

export const RULES = [
  {
    code: 'V-02',
    title: 'Carton range overlap',
    severity: SEVERITY.ERROR,
    phases: [PHASE.EDIT, PHASE.SAVE, PHASE.SUBMIT, PHASE.APPROVE],
    // Each range is compared with the one before it only. The server reports every overlapping pair (F6).
    evaluate: (ctx) => byGroup(ctx.pl).flatMap(([, rows]) => findRangeOverlaps(toRanges(rows))).map((hit) => finding(
      'V-02',
      SEVERITY.ERROR,
      'Carton range overlap',
      `Cartons ${formatRanges([{ from: hit.from, to: hit.to }])} appear in more than one row.`,
      [rowTarget(hit.a.row), rowTarget(hit.b.row)],
      { from: hit.from, to: hit.to },
    )),
  },
  {
    code: 'V-06',
    title: 'Structurally impossible carton data',
    severity: SEVERITY.ERROR,
    phases: [PHASE.EDIT, PHASE.SAVE, PHASE.SUBMIT, PHASE.APPROVE],
    evaluate: (ctx) => {
      const out = [];
      allRows(ctx.pl).forEach((row) => {
        const label = `Cartons ${row.cartonFrom ?? '?'}-${row.cartonTo ?? '?'}`;
        const push = (msg, values) => out.push(finding(
          'V-06', SEVERITY.ERROR, 'Structurally impossible carton data',
          `${label}: ${msg}`, [rowTarget(row)], values,
        ));
        if (!row.cartonFrom || !row.cartonTo) push('the carton range is incomplete.', { from: row.cartonFrom, to: row.cartonTo });
        else if (Number(row.cartonTo) < Number(row.cartonFrom)) push('the "to" carton is before the "from" carton.', { from: row.cartonFrom, to: row.cartonTo });
        if (cartonCount(row) > 0 && piecesPerCarton(row) <= 0) push('pieces per carton works out to zero.', { pieces: piecesPerCarton(row) });
        if (row.packingType === PACKING_TYPE.RATIO && !Number(row.assortmentsPerCarton)) push('ratio cartons need assortments per carton.', { assortmentsPerCarton: row.assortmentsPerCarton });
        if (row.packingType === PACKING_TYPE.MPB && !Number(row.mpbPerCarton)) push('master-polybag cartons need MPB per carton.', { mpbPerCarton: row.mpbPerCarton });
        // Pieces are integers — always (PRD §24.15).
        Object.entries(sizeQtyPerCarton(row)).forEach(([size, qty]) => {
          if (qty < 0) push(`size ${size} has a negative quantity.`, { size, qty });
          else if (!Number.isInteger(qty)) push(`size ${size} has a fractional quantity; pieces must be whole numbers.`, { size, qty });
        });
      });
      return out;
    },
  },
  {
    code: 'V-07',
    title: 'Gross weight below net',
    severity: SEVERITY.WARN,
    phases: [PHASE.SAVE, PHASE.SUBMIT, PHASE.APPROVE],
    evaluate: (ctx) => {
      const out = [];
      allRows(ctx.pl).forEach((row) => {
        const net = Number(row.netWeightKg) || 0;
        const gross = Number(row.grossWeightKg) || 0;
        if (net > 0 && gross > 0 && gross < net) {
          out.push(finding(
            'V-07', SEVERITY.WARN, 'Gross weight below net',
            `Cartons ${row.cartonFrom}-${row.cartonTo}: gross ${gross} kg is below net ${net} kg.`,
            [rowTarget(row)], { net, gross }, true,
          ));
        }
      });
      // The same check at document level, because rounding can only ever make this worse.
      const t = ctx.totals;
      if (t && t.netWeightKg > 0 && t.grossWeightKg > 0 && t.grossWeightKg < t.netWeightKg) {
        out.push(finding(
          'V-07', SEVERITY.WARN, 'Gross weight below net',
          `Shipment total gross ${t.grossWeightKg} kg is below net ${t.netWeightKg} kg.`,
          [{ type: 'PL', id: ctx.pl?.id, label: ctx.pl?.plNo }],
          { net: t.netWeightKg, gross: t.grossWeightKg }, true,
        ));
      }
      return out;
    },
  },
];

// ─── Entry point ────────────────────────────────────────────────────────────────

/**
 * Run the rules for one phase. `ctx` carries what they read: { pl, totals }.
 *
 * Returns the findings plus the two answers screens actually want: what is blocking,
 * and whether the user may proceed.
 */
export const validate = (ctx, options = {}) => {
  const { phase = PHASE.SAVE } = options;

  const findings = RULES
    .filter((rule) => rule.phases.includes(phase))
    .flatMap((rule) => rule.evaluate(ctx, phase) || []);

  const errors = findings.filter((f) => f.severity === SEVERITY.ERROR);
  const warnings = findings.filter((f) => f.severity === SEVERITY.WARN);
  const infos = findings.filter((f) => f.severity === SEVERITY.INFO);

  // BR-03: a warning never blocks an authorised user — it blocks an unacknowledged
  // one, and only where the PRD asks for a reason before moving the document on.
  const gatedPhase = phase === PHASE.SUBMIT || phase === PHASE.APPROVE
    || phase === PHASE.STICKER || phase === PHASE.DOC_GEN
    || phase === PHASE.INVOICE_APPROVE;
  const unacknowledged = warnings.filter((w) => w.acknowledgeable && !w.acknowledged);
  const blocking = [...errors, ...(gatedPhase ? unacknowledged : [])];

  return {
    findings,
    errors,
    warnings,
    infos,
    unacknowledged,
    blocking,
    canProceed: blocking.length === 0,
  };
};
