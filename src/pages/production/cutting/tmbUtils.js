/**
 * BR-FR-04-03 — a part+size row passes when the Top, Middle and Bottom
 * measurements agree within the tolerance. A saved row carries the server's own
 * verdict; this recomputes it live while the grid is being filled in.
 */
export const tmbRowInTolerance = (row, toleranceCm = 0.5) => {
  const readings = [row?.top, row?.middle, row?.bottom].filter((v) => v != null && v !== '');
  if (readings.length < 3) return true; // incomplete rows are pending, not failed
  return Math.max(...readings) - Math.min(...readings) <= toleranceCm;
};

/** Largest gap between the three readings; null while any is missing. */
export const tmbRowSpread = (row) => {
  const readings = [row?.top, row?.middle, row?.bottom].filter((v) => v != null && v !== '');
  if (readings.length < 3) return null;
  return Math.round((Math.max(...readings) - Math.min(...readings)) * 100) / 100;
};

/**
 * BR-FR-06-07 — the lays of a Cut PO that may not be bundled yet: every lay on its cutting report needs a passed
 * Top-Middle-Bottom check, judged by the lay's newest check (a failed check followed by a passing re-check clears
 * it). `checks` are the Cut PO's TMB checks; a lay with none, or whose newest is pending or failed, is returned.
 */
export const laysAwaitingTmb = (reportLays, checks) => {
  const newest = new Map();
  (checks || []).forEach((c) => {
    const seen = newest.get(c.layAuditId);
    if (!seen || c.id > seen.id) newest.set(c.layAuditId, c);
  });
  return (reportLays || []).filter((lay) => newest.get(lay.layAuditId)?.status !== 'PASSED');
};
